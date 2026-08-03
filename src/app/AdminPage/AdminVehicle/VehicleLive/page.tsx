"use client"

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Radio,
  Volume2,
  RotateCw,
  Download,
  X,
  WifiOff,
  Camera,
  Maximize2,
  Minimize2,
  Grid,
  Square
} from "lucide-react";

interface CameraFeed {
  id: string
  name: string
  location: string
  status: "REC" | "OFFLINE"
  detectionsCount: number
  currentPlate?: string
  imagePlaceholderUrl?: string
}

interface DetectionEvent {
  plate: string
  gate: string
  time: string
  type: "Entry" | "Exit"
}

const initialCameraFeeds: CameraFeed[] = [
  { id: "1", name: "Gate 1 — Entry", location: "Main Entrance", status: "REC", detectionsCount: 12, currentPlate: "ABC 1234", imagePlaceholderUrl: "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?q=80&w=600&auto=format&fit=crop" },
  { id: "2", name: "Gate 2 — Exit", location: "Main Entrance", status: "REC", detectionsCount: 8, currentPlate: "XYZ 5678", imagePlaceholderUrl: "https://images.unsplash.com/photo-1605559424843-9e4c228bf1c2?q=80&w=600&auto=format&fit=crop" },
  { id: "3", name: "Parking Area A", location: "Basement Level 1", status: "REC", detectionsCount: 4, currentPlate: "DEF 9012", imagePlaceholderUrl: "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?q=80&w=600&auto=format&fit=crop" },
  { id: "4", name: "Visitor Lane", location: "Side Entrance", status: "REC", detectionsCount: 3, currentPlate: "GHI 3456", imagePlaceholderUrl: "https://images.unsplash.com/photo-1558981806-ec527fa84c39?q=80&w=600&auto=format&fit=crop" },
  { id: "5", name: "Parking Area B", location: "Basement Level 2", status: "REC", detectionsCount: 6, currentPlate: "00-020-MM", imagePlaceholderUrl: "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?q=80&w=600&auto=format&fit=crop" },
  { id: "6", name: "Rear Gate", location: "Back Entrance", status: "OFFLINE", detectionsCount: 0 },
]

const detectionLogs: DetectionEvent[] = [
  { plate: "ABC 1234", gate: "Gate 1", time: "14:32:15", type: "Entry" },
  { plate: "XYZ 5678", gate: "Gate 2", time: "14:28:42", type: "Exit" },
  { plate: "DEF 9012", gate: "Gate 1", time: "14:15:33", type: "Entry" },
  { plate: "GHI 3456", gate: "Visitor", time: "14:02:18", type: "Entry" },
  { plate: "JKL 7890", gate: "Gate 2", time: "13:58:04", type: "Exit" },
]



const Page = () => {

  // Live vehicle monitoring is intentionally disabled.
  return <div className="min-h-screen bg-white p-10 text-sm text-slate-600">Live vehicle monitoring is commented out.</div>
}

export default Page