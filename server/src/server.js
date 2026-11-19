import "dotenv/config"
import { checkEnv } from "./config/env.js";
import app from "./app.js"

checkEnv();
const PORT = process.env.PORT || 5000

app.listen(PORT, ()=>{
    console.log(`Bismillah, Server running on ${PORT}`)
})

