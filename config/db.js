
import { MongoClient } from "mongodb";
import dotenv from "dotenv";

dotenv.config();

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error("MONGODB_URI is missing in .env file");
}

const client = new MongoClient(uri);

let db;

const connectDB = async () => {
  try {
    if (db) return db;

    await client.connect();

    db = client.db("social_development");
    await db.collection("eventParticipants").createIndex(
  {
    eventId: 1,
    userEmail: 1,
  },
  {
    unique: true,
  }
);

    console.log("MongoDB Connected Successfully!");

    return db;
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    throw error;
  }
};

export default connectDB;
