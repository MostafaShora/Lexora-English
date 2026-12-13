import { Env } from "./env.config"
import mongoose from "mongoose";

const connectDatabase = async() => {
    if (mongoose.connection.readyState === 1) return;
    await mongoose.connect(Env.MONGO_URI);
};

export default connectDatabase;