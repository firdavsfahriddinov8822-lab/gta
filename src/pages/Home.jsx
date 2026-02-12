import React from "react";
import { Link } from "react-router-dom";

export default function Home(){
  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8">
      <div className="grid md:grid-cols-2 gap-6 items-center">
        <div className="space-y-4">
          <h1 className="text-3xl md:text-5xl font-black leading-tight">
            Mini GTA — React + Three.js
          </h1>
          <p className="opacity-80">
            Bitta sahifali demo: piyoda yurish, mashinaga o‘tirish, faralar, minimap, svetafor, NPC.
            (Performance uchun optimizatsiya qilingan: faralar faqat player mashinasida spotlight).
          </p>

          <div className="flex gap-3 flex-wrap">
            <Link className="btn btn-primary" to="/game">▶ O‘ynash</Link>
            <Link className="btn btn-outline" to="/help">📌 Yordam</Link>
          </div>

          <div className="stats stats-vertical md:stats-horizontal shadow bg-base-100">
            <div className="stat">
              <div className="stat-title">Control</div>
              <div className="stat-value text-xl">WASD</div>
              <div className="stat-desc">F — enter/exit</div>
            </div>
            <div className="stat">
              <div className="stat-title">Lights</div>
              <div className="stat-value text-xl">L / K</div>
              <div className="stat-desc">low / high</div>
            </div>
            <div className="stat">
              <div className="stat-title">Attack</div>
              <div className="stat-value text-xl">RMB</div>
              <div className="stat-desc">1/2/3 weapon</div>
            </div>
          </div>
        </div>

        <div className="card bg-base-100 shadow-xl">
          <div className="card-body">
            <h2 className="card-title">Tavsiya (qotmasligi uchun)</h2>
            <ul className="list-disc pl-5 opacity-80 space-y-1">
              <li>PixelRatio 1.25</li>
              <li>Sun shadow 1024</li>
              <li>SpotLight faqat player mashinada</li>
              <li>NPC va cars soni limit</li>
            </ul>
            <div className="card-actions justify-end">
              <Link className="btn btn-sm btn-secondary" to="/game">Open Game</Link>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
