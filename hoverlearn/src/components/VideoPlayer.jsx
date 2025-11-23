import React from "react";

export default function VideoPlayer({ videoSrc, onFileSelect, onTimeUpdate }) {
  return (
    <div style={{ maxWidth: 960, margin: "20px auto" }}>
      <label>
        Upload Video (MP4):
        <input
          type="file"
          accept="video/mp4"
          onChange={(e) => onFileSelect && onFileSelect(e.target.files[0])}
          style={{ marginLeft: 10 }}
        />
      </label>

      <video
        id="main-video"
        controls
        onTimeUpdate={onTimeUpdate}
        style={{
          width: "100%",
          marginTop: 20,
          borderRadius: 8,
          background: "#000",
        }}
      >
        {videoSrc && <source src={videoSrc} type="video/mp4" />}
        Your browser does not support HTML5 video.
      </video>
    </div>
  );
}
