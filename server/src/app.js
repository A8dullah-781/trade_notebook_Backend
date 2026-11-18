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

const app = express()
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());
app.use('/auth', authRoutes)  
app.use('/me', meRoutes)
app.use('/strategies', strategyRoutes)
app.use('/pairs', pairsRoutes)
app.use('/trades', tradesRoute)
app.use('/dashboard', dashboardRoutes)
app.use('/notes', notesRoutes)

app.get('/health', (req, res)=>{res.status(200).json({status: "ok"})})

app.use(errorHandler);

export default app