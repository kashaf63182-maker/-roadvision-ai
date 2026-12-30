
import React, { useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase";

const API_URL = "http://127.0.0.1:8000/api/process-video";

const authInputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "13px 14px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  fontSize: "15px"
};

export default function App() {
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [resultName, setResultName] = useState("");

  // Supabase authentication state
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authMessage, setAuthMessage] = useState("");

  const inputRef = useRef(null);

  // Check existing login and listen for login/logout changes
  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data?.session ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => setSession(nextSession)
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Save the signed-in user's profile in the profiles table
  useEffect(() => {
    if (!session?.user) return;

    const user = session.user;
    supabase.from("profiles").upsert({
      id: user.id,
      full_name: user.user_metadata?.full_name || user.email || ""
    }).then(({ error }) => {
      if (error) console.error("Profile save error:", error.message);
    });
  }, [session]);

  async function handleAuth(event) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    setAuthMessage("");

    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } }
        });
        if (error) throw error;

        if (data.session) {
          setAuthMessage("Account created successfully.");
        } else {
          setAuthMessage("Account created. Check your email to confirm your account, then log in.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        });
        if (error) throw error;
      }
    } catch (err) {
      setAuthError(err.message || "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();
    if (error) setAuthError(error.message);
    else {
      setFile(null);
      setResultUrl("");
      setResultName("");
      setError("");
    }
  }

  // Clean up generated video URL
  useEffect(() => {
    return () => {
      if (resultUrl) {
        URL.revokeObjectURL(resultUrl);
      }
    };
  }, [resultUrl]);

  // Select and validate video
  function chooseFile(nextFile) {
    setError("");
    setResultName("");

    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
    }

    setResultUrl("");

    if (!nextFile) {
      setFile(null);
      return;
    }

    const allowed = [".mp4", ".mov", ".avi", ".m4v"];

    const ext =
      "." + (nextFile.name.split(".").pop() || "").toLowerCase();

    if (!allowed.includes(ext)) {
      setError("Please select an MP4, MOV, AVI or M4V video.");
      setFile(null);
      return;
    }

    if (nextFile.size > 100 * 1024 * 1024) {
      setError(
        "The video is larger than 100 MB. Please choose a smaller video."
      );
      setFile(null);
      return;
    }

    setFile(nextFile);
  }

  // Process uploaded video
  async function processVideo() {
    if (!file) {
      setError("Please choose a road video first.");
      return;
    }

    setBusy(true);
    setError("");
    setResultName("");

    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
    }

    setResultUrl("");

    const formData = new FormData();
   formData.append("file", file);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        body: formData
      });

      // Handle backend errors correctly
      if (!response.ok) {
        let message = `Processing failed (${response.status}).`;

        try {
          const data = await response.json();

          if (typeof data.detail === "string") {
            message = data.detail;
          } else if (data.detail) {
            message = JSON.stringify(data.detail, null, 2);
          } else {
            message = JSON.stringify(data, null, 2);
          }
        } catch {
          // Keep default error message
        }

        throw new Error(message);
      }

      // Receive processed video
      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("The backend returned an empty video.");
      }

      const url = URL.createObjectURL(blob);

      setResultUrl(url);
      setResultName("RoadVision_Processed.mp4");

    } catch (err) {
      console.error("Video processing error:", err);

      const message = err?.message || "An unexpected error occurred.";

      setError(
        message.includes("Failed to fetch")
          ? "Cannot connect to the backend. Make sure FastAPI is running at http://127.0.0.1:8000."
          : message
      );

    } finally {
      setBusy(false);
    }
  }

  // Download processed video
  function downloadResult() {
    if (!resultUrl) return;

    const a = document.createElement("a");

    a.href = resultUrl;
    a.download = resultName || "RoadVision_Processed.mp4";

    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  if (!session) {
    return (
      <div className="page">
        <header className="topbar">
          <a className="brand" href="#">
            <span className="brand-mark">RV</span>
            <span>RoadVision <b>AI</b></span>
          </a>
          <span className="top-label">Computer Vision Studio</span>
        </header>

        <main className="container">
          <section className="workspace" style={{ maxWidth: "460px", margin: "70px auto" }}>
            <div className="section-heading">
              <div>
                <h2>{authMode === "login" ? "Welcome back" : "Create your account"}</h2>
                <p>{authMode === "login" ? "Log in to continue to RoadVision AI." : "Sign up to get started with RoadVision AI."}</p>
              </div>
            </div>

            <form onSubmit={handleAuth} style={{ display: "grid", gap: "14px" }}>
              {authMode === "signup" && (
                <input
                  type="text"
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  style={authInputStyle}
                />
              )}
              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={authInputStyle}
              />
              <input
                type="password"
                placeholder="Password (at least 6 characters)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
                style={authInputStyle}
              />

              {authError && <div className="error" role="alert">{authError}</div>}
              {authMessage && <p role="status">{authMessage}</p>}

              <button className="primary-button" type="submit" disabled={authBusy}>
                {authBusy ? "Please wait..." : authMode === "login" ? "Log in" : "Create account"}
              </button>
            </form>

            <p style={{ textAlign: "center", marginTop: "18px" }}>
              {authMode === "login" ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === "login" ? "signup" : "login");
                  setAuthError("");
                  setAuthMessage("");
                }}
                style={{ border: 0, background: "none", color: "#2563eb", cursor: "pointer", fontWeight: 600 }}
              >
                {authMode === "login" ? "Sign up" : "Log in"}
              </button>
            </p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="page">

      {/* Header */}
      <header className="topbar">
        <a className="brand" href="#">
          <span className="brand-mark">RV</span>
          <span>RoadVision <b>AI</b></span>
        </a>

        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span className="top-label">
            <span className="status-dot" />
            {session.user.email}
          </span>
          <button type="button" onClick={handleLogout} className="download-button">
            Log out
          </button>
        </div>
      </header>

      <main className="container">

        {/* Introduction */}
        <section className="intro">
          <div className="eyebrow">
            ROAD EDGE DETECTION PLATFORM
          </div>

          <h1>
            See the road<br />
            <span>more clearly.</span>
          </h1>

          <p>
            Upload a driving video and detect road lane boundaries
            using classic computer vision techniques.
          </p>
        </section>

        {/* Video Processing */}
        <section className="workspace">

          <div className="section-heading">
            <div>
              <h2>Video processing</h2>
              <p>Choose a road video to begin.</p>
            </div>

            <span className="format-pill">
              MP4 · MOV · AVI · M4V
            </span>
          </div>

          {/* Video input */}
          <input
            ref={inputRef}
            className="hidden-input"
            type="file"
            accept="video/mp4,video/quicktime,video/x-msvideo,.m4v"
            onChange={(e) =>
              chooseFile(e.target.files?.[0] || null)
            }
          />

          {/* Upload area */}
          <button
            className="dropzone"
            onClick={() => inputRef.current?.click()}
            type="button"
            disabled={busy}
          >
            <span className="upload-icon">↑</span>

            <strong>
              {file ? file.name : "Choose a road video"}
            </strong>

            <span>
              {file
                ? `${(file.size / (1024 * 1024)).toFixed(1)} MB · Click to change`
                : "Click to browse your computer · Maximum 100 MB"}
            </span>
          </button>

          {/* Error message */}
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}

          {/* Detection pipeline */}
          <div className="methods">
            <h3>Detection pipeline</h3>

            <div className="method-grid">
              {[
                "Grayscale",
                "Canny edges",
                "Sobel gradients",
                "Hough lines"
              ].map((item, index) => (
                <div className="method" key={item}>
                  <span className="method-number">
                    0{index + 1}
                  </span>

                  <span>{item}</span>

                  <span className="check">✓</span>
                </div>
              ))}
            </div>
          </div>

          {/* Process button */}
          <button
            className="primary-button"
            onClick={processVideo}
            disabled={!file || busy}
          >
            {busy ? (
              <>
                <span className="spinner" />
                Processing video...
              </>
            ) : (
              "Process video"
            )}
          </button>

          <p className="privacy-note">
            Your video is sent to your local RoadVision backend
            for processing.
          </p>

        </section>

        {/* Processed video result */}
        {resultUrl && (
          <section className="result-card">

            <div className="result-heading">
              <div>
                <span className="success-label">
                  PROCESSING COMPLETE
                </span>

                <h2>Your processed video</h2>
              </div>

              <button
                className="download-button"
                onClick={downloadResult}
              >
                ↓ Download MP4
              </button>
            </div>

            <video
              className="video-preview"
              src={resultUrl}
              controls
            />

          </section>
        )}

        {/* Footer */}
        <footer>
          <span>RoadVision AI</span>

          <span>
            Built with OpenCV · Canny · Sobel · Hough Transform
          </span>
        </footer>

      </main>
    </div>
  );
}
