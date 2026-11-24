import express from "express";
import authRoutes from './routes/auth.routes.js'
import { errorHandler } from "./middleware/errorHandler.js";
import meRoutes from './routes/me.routes.js'
import strategyRoutes from './routes/strategies.routes.js'
import pairsRoutes from './routes/pairs.routes.js'
import tradesRoute from './routes/trades.routes.js'
import dashboardRoutes from './routes/dashboard.routes.js'
import notesRoutes from './routes/notes.routes.js'
import cors from 'cors'
import pinoHttp from "pino-http";
import logger from "./config/logger.js";
import helmet from "helmet";
import { ApiError } from "./utils/ApiError.js";

const app = express()
app.set("trust proxy", 1);
app.use(pinoHttp({ logger }));
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json({ limit: "10kb" }));
app.use('/auth', authRoutes)  
app.use('/me', meRoutes)
app.use('/strategies', strategyRoutes)
app.use('/pairs', pairsRoutes)
app.use('/trades', tradesRoute)
app.use('/dashboard', dashboardRoutes)
app.use('/notes', notesRoutes)

app.get('/health', (req, res)=>{res.status(200).json({status: "ok"})})
app.use((req, res, next) => {
  next(new ApiError(404, "Route not found"));
});
app.use(errorHandler);

export default app