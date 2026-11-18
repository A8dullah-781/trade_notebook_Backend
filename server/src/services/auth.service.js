import bcrypt from "bcrypt";
import pool from "../config/db.js";
import { ApiError } from "../utils/ApiError.js";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { sendVerificationEmail } from "./helper.service.js";
import { createEmailToken } from "./helper.service.js";
import { sendResetEmailPassEmail } from "./helper.service.js";
import { generateToken } from "../utils/tokens.js";
import { hashToken } from "../utils/tokens.js";

export async function signupUser({ name, email, password, timezone }) {
  // 1. Hash the password
  const passwordHash = await bcrypt.hash(password, 10);

  // 2. Borrow one connection from the pool
  const client = await pool.connect();

  try {
    // 3. Start the transaction
    await client.query("BEGIN");

    // 4. Insert the user. RETURNING gives us the new row (we need its id)
    const userResult = await client.query(
      `INSERT INTO users (name, email, password_hash, timezone)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, timezone`,
      [name, email, passwordHash, timezone],
    );
    const user = userResult.rows[0];

    // 5. Insert the 3 default strategies for this user
    const defaultStrategies = ["Trend pullback", "Reversal", "Breakout"];
    for (const strategyName of defaultStrategies) {
      await client.query(
        `INSERT INTO strategies (user_id, name) VALUES ($1, $2)`,
        [user.id, strategyName],
      );
    }

    // 6. Everything worked: make it final
    await client.query("COMMIT");

    return user;
  } catch (err) {
    // 7. Something failed: undo everything since BEGIN
    await client.query("ROLLBACK");

    // Duplicate email
    if (err.code === "23505") {
      throw new ApiError(409, "Email already registered");
    }

    // Anything else is unexpected
    throw err;
  } finally {
    // 8. Always give the connection back
    client.release();
  }
}

export async function loginUser({ email, password }) {
  const result = await pool.query(
    `SELECT id, name, email, password_hash, token_version FROM users WHERE lower(email) = $1`,
    [email],
  );

  const user = result.rows[0];
  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

    if (!user.password_hash) {
    throw new ApiError(401, "This account uses Google sign-in");
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);
  if (!isMatch) {
    throw new ApiError(401, "Invalid email or password");
  }

  const token = jwt.sign({ id: user.id, tv: user.token_version }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

  return { user: { id: user.id, name: user.name, email: user.email }, token };
}

export async function googleLogin(googleIdToken, userTimezone) {
  // STEP 1: Verify the token with Google
  const googleAuthClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  let verifiedGoogleTicket;
  try {
    verifiedGoogleTicket = await googleAuthClient.verifyIdToken({
      idToken: googleIdToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
  } catch (err) {
    throw new ApiError(401, "Invalid Google token");
  }

  // STEP 2: Read the data inside the verified token
  const googleProfile = verifiedGoogleTicket.getPayload();

  if (!googleProfile.email_verified) {
    throw new ApiError(401, "Google email is not verified");
  }

  const googleEmail = googleProfile.email.toLowerCase().trim();

  // STEP 3: Is this Google person already our user? (find by google_id)
  let loggedInUser;

  const userSearchByGoogleId = await pool.query(
    `SELECT id, name, email, token_version FROM users WHERE google_id = $1`,
    [googleProfile.sub],
  );
  loggedInUser = userSearchByGoogleId.rows[0];

  // STEP 4: Not found by google_id. Same email as a normal account? Link it (option A)
  if (!loggedInUser) {
    const userSearchByEmail = await pool.query(
      `SELECT id FROM users WHERE lower(email) = $1`,
      [googleEmail],
    );
    const existingAccountWithSameEmail = userSearchByEmail.rows[0];

    if (existingAccountWithSameEmail) {
      const linkedAccountResult = await pool.query(
        `UPDATE users
         SET google_id = $1,
             password_hash = CASE WHEN email_verified THEN password_hash ELSE NULL END,
             email_verified = true,
             token_version = token_version + 1
         WHERE id = $2
         RETURNING id, name, email, token_version`,
        [googleProfile.sub, existingAccountWithSameEmail.id],
      );
      loggedInUser = linkedAccountResult.rows[0];
    }
  }

  // STEP 5: Still no user. Brand new person: create user + 3 default strategies
  // This is the only place userTimezone is used
  if (!loggedInUser) {
    const databaseClient = await pool.connect();

    try {
      await databaseClient.query("BEGIN");

      // Google may not send a name, so fall back to the part before @
      const newUserName = (
        googleProfile.name || googleEmail.split("@")[0]
      ).slice(0, 50);

      const createdUserResult = await databaseClient.query(
        `INSERT INTO users (name, email, google_id, timezone, email_verified)
         VALUES ($1, $2, $3, $4, true)
         RETURNING id, name, email, token_version`,
        [newUserName, googleEmail, googleProfile.sub, userTimezone],
      );
      loggedInUser = createdUserResult.rows[0];

      const defaultStrategyNames = ["Trend pullback", "Reversal", "Breakout"];
      for (const defaultStrategyName of defaultStrategyNames) {
        await databaseClient.query(
          `INSERT INTO strategies (user_id, name) VALUES ($1, $2)`,
          [loggedInUser.id, defaultStrategyName],
        );
      }

      await databaseClient.query("COMMIT");
    } catch (err) {
      await databaseClient.query("ROLLBACK");

      // Duplicate email or google_id (two requests at the same moment)
      if (err.code === "23505") {
        throw new ApiError(409, "Account already exists, try again");
      }
      throw err;
    } finally {
      databaseClient.release();
    }
  }

  // STEP 6: Sign our own JWT, same shape as loginUser
  const ourJwtToken = jwt.sign(
    { id: loggedInUser.id, tv: loggedInUser.token_version },
    process.env.JWT_SECRET,
    { expiresIn: "7d" },
  );

  return {
    user: {
      id: loggedInUser.id,
      name: loggedInUser.name,
      email: loggedInUser.email,
    },
    token: ourJwtToken,
  };
}

export async function verifyGoogleToken(googleIdToken) {
  const googleAuthClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

  let verifiedGoogleTicket;
  try {
    verifiedGoogleTicket = await googleAuthClient.verifyIdToken({
      idToken: googleIdToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
  } catch (err) {
    throw new ApiError(401, "Invalid Google token");
  }

  return verifiedGoogleTicket.getPayload();
}