import React from "react";

export default function SubtitleUpload({ onSubtitleFile }) {
  return (
    <div style={{ marginTop: 20 }}>
      <label>
        Upload Subtitle (SRT / VTT):
        <input
          type="file"
          accept=".srt,.vtt"
          onChange={(e) => onSubtitleFile(e.target.files[0])}
        />
      </label>
    </div>
  );
}
