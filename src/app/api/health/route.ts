import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { logger } from "@/lib/logger";
import { connectDB } from "@/lib/mongodb";

// GET /api/health — Lightweight readiness endpoint for uptime checks & deployment verification
export async function GET() {
  try {
    await connectDB();
    const isConnected = mongoose.connection.readyState === 1;

    if (!isConnected) {
      return NextResponse.json(
        {
          status: "degraded",
          mongodb: "disconnected",
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      status: "ok",
      mongodb: "connected",
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    logger.error("Health check failed", { error: err });
    return NextResponse.json(
      {
        status: "error",
        mongodb: "error",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
