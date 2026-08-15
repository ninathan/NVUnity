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

  const [time, setTime] = useState("");
  const [date, setDate] = useState("");

  //Tracks which camera is expanded
  const [expandedCameraId, setExpandedCameraId] = useState<string | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setTime(now.toLocaleTimeString("en-US", { hour12: true }))
      setDate(now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }))
    }
    updateTime()
    const interval = setInterval(updateTime, 1000)
    return () => clearInterval(interval)
  })


  //filter out variables for layout swapping 
  const activeExpandedCamera = initialCameraFeeds.find((feed) => feed.id === expandedCameraId);


  return (
    <div className="min-h-screen bg-[#020B14] text-slate-200 flex flex-col font-sans select-none antialiased">

      {/* header */}
      <header className="h-16 border-b border-[#0F2238] bg-[#051322] px-6 flex items-center justify-between shrink-0 shadow-lg z-30">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-[#00C4A7]/10 rounded border border-[#00C4A7]/30 text-[#00C4A7]">
              <Camera className="w-4 h-4" />
            </div>
            <span className="font-bold tracking-wider text-white text-md">NVUnity CCTV</span>
            <span className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest bg-red-500/10 border border-red-500/20 text-red-500 px-2 py-0.5 rounded animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500" /> LIVE
            </span>
          </div>
          <span>|</span>
          <div className="hidden md:flex items-center gap-4 text-xs font-semibold text-slate-400">
            <span className="text-[#00C4A7]">5/6 Active</span>
            <span className="text-amber-500">1 Offline</span>
          </div>
        </div>

        <div className="text-center">
          <div className="text-lg font-mono font-bold tracking-widest text-white">{time || "10:48:07 AM"}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400 font-medium">{date || "Sat, Jul 18, 2026"}</div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center bg-[#091D33] p-1 rounded-lg border border-[#0F2238]">
            <button 
              onClick={() => setExpandedCameraId(null)}
              className={`p-1.5 rounded transition-colors ${!expandedCameraId ? "text-[#00C4A7] bg-[#041527]" : "text-slate-400 hover:text-white"}`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setExpandedCameraId(initialCameraFeeds[0].id)}
              className={`p-1.5 rounded transition-colors ${expandedCameraId ? "text-[#00C4A7] bg-[#041527]" : "text-slate-400 hover:text-white"}`}
            >
              <Square className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 text-slate-400">
            <button className="p-2 hover:text-white transition-colors"><Volume2 className="w-4.5 h-4.5" /></button>
            <button className="p-2 hover:text-white transition-colors"><RotateCw className="w-4.5 h-4.5" /></button>
            <button className="p-2 hover:text-white transition-colors"><Download className="w-4.5 h-4.5" /></button>
          </div>

          <Link href="/AdminPage/AdminVehicle">
            <button className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/40 hover:bg-red-900/60 border border-red-800/40 text-red-400 hover:text-red-200 font-bold text-xs rounded-lg transition-all shadow-inner">
              <X className="w-3.5 h-3.5" />
              Exit
            </button>
          </Link>
        </div>

      </header>
    </div>
  )
}

export default Page
