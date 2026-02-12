import React from "react";

export default function Help(){
  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8 space-y-4">
      <div className="card bg-base-100 shadow">
        <div className="card-body">
          <h2 className="card-title">Boshqaruv</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="alert">
              <span><b>WASD</b> — yurish / haydash</span>
            </div>
            <div className="alert">
              <span><b>F</b> — mashinaga o‘tirish / tushish</span>
            </div>
            <div className="alert">
              <span><b>L</b> — low beam</span>
            </div>
            <div className="alert">
              <span><b>K</b> — high beam</span>
            </div>
            <div className="alert">
              <span><b>1/2/3</b> — weapon</span>
            </div>
            <div className="alert">
              <span><b>Mouse Left Drag</b> — kamera</span>
            </div>
            <div className="alert">
              <span><b>Mouse Right</b> — attack</span>
            </div>
            <div className="alert">
              <span><b>M</b> — minimap kattalashadi</span>
            </div>
          </div>
          <div className="divider">Muammo bo‘lsa</div>
          <p className="opacity-80">
            Agar FPS past bo‘lsa: Game sahifada <b>Performance</b> toggle bor — shadows/quality pasaytiradi.
          </p>
        </div>
      </div>
    </div>
  );
}
