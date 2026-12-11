
import "dotenv/config";
import express from "express";
import cors from "cors";
import connectDB from "./config/db.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./config/auth.js";
import eventRoutes from "./routes/eventRoutes.js";

const app = express();


// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5000",
     credentials: true,
  })
);

// BetterAuth route must come before express.json()
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.use("/api/events", eventRoutes);

// Test route
app.get("/", (req, res) => {
  res.send("Social Development API is running!");
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Server is working properly",
  });
});

// Start server after MongoDB connection
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    await connectDB();

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
};

startServer();
