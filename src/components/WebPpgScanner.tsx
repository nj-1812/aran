import React, { useState, useEffect, useRef } from "react";
import { 
  Heart, 
  Camera, 
  Activity, 
  Zap, 
  Info, 
  AlertCircle, 
  CheckCircle2, 
  Sliders, 
  RotateCcw,
  Sparkles,
  Play,
  Square
} from "lucide-react";

interface WebPpgScannerProps {
  onBpmCalculated?: (bpm: number) => void;
  className?: string;
}

interface BrightnessEntry {
  val: number;
  matchesPeak: boolean;
  time: number;
}

export function WebPpgScanner({ onBpmCalculated, className = "" }: WebPpgScannerProps) {
  const [isActive, setIsActive] = useState<boolean>(false);
  const [mode, setMode] = useState<"optical" | "simulation">("simulation");
  const [bpm, setBpm] = useState<number>(0);
  const [confidence, setConfidence] = useState<number>(0);
  const [statusText, setStatusText] = useState<string>("Ready to monitor. Select input source below.");
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [cameraPermission, setCameraPermission] = useState<"prompt" | "granted" | "denied">("prompt");
  const [isFingerPlaced, setIsFingerPlaced] = useState<boolean>(false);
  const [redDominanceIndex, setRedDominanceIndex] = useState<number>(0);

  // Simulation controls
  const [simTargetBpm, setSimTargetBpm] = useState<number>(72);
  const [simNoise, setSimNoise] = useState<number>(5);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const graphCanvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  
  // High-performance state tracking
  const signalHistoryRef = useRef<BrightnessEntry[]>([]);
  const simPhaseRef = useRef<number>(0);
  const lastUpdateTimeRef = useRef<number>(performance.now());
  const stableBpmRef = useRef<number>(0);

  // Clean-up on unmount
  useEffect(() => {
    return () => {
      stopScannerEngine();
    };
  }, []);

  // Watch Mode/Simulation Slider alterations during active scans
  useEffect(() => {
    if (isActive) {
      // Re-initialize graph or values
      signalHistoryRef.current = [];
    }
  }, [mode, simTargetBpm, simNoise]);

  // Activate / Deactivate Scanner
  const handleToggleScanner = async () => {
    if (isActive) {
      stopScannerEngine();
      setIsActive(false);
      setBpm(0);
      setConfidence(0);
      setIsFingerPlaced(false);
      setRedDominanceIndex(0);
      setStatusText("Scanner deactivated.");
    } else {
      setIsActive(true);
      setBpm(0);
      setConfidence(0);
      signalHistoryRef.current = [];
      
      if (mode === "optical") {
        await startOpticalCamera();
      } else {
        setStatusText("Clinical Simulator running. Emulating cardiovascular photoplethysmogram waves.");
        startAnalysisLoop();
      }
    }
  };

  // Turn on rear camera & try device flashlight / torch
  const startOpticalCamera = async () => {
    setStatusText("Requesting back camera permission with flashlight capability...");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment", // Force rear camera where the lens and flashlight are close
          width: { ideal: 160 },
          height: { ideal: 120 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(err => {
          console.warn("Video play interrupted", err);
        });
        setCameraPermission("granted");
        setStatusText("Camera feed established. Place fingertip completely over lens.");

        // Request flashlight / torch constraints from camera track
        try {
          const track = stream.getVideoTracks()[0];
          if (track) {
            const capabilities = typeof track.getCapabilities === "function" ? track.getCapabilities() : {} as any;
            if (capabilities.torch) {
              await track.applyConstraints({
                advanced: [{ torch: true } as any]
              });
              setTorchSupported(true);
              setStatusText("Flashlight activated! Ensure fingertip tightly covers camera.");
            } else {
              setTorchSupported(false);
              console.warn("Torch not supported on this browser/hardware.");
            }
          }
        } catch (torchErr) {
          console.warn("Could not activate camera torch configuration:", torchErr);
        }

        startAnalysisLoop();
      }
    } catch (err) {
      console.error("Back camera access failure:", err);
      setCameraPermission("denied");
      setMode("simulation"); // Fallback automatically for a seamless user experience
      setStatusText("Webcam access failed or denied. Automatically rolled back to simulation engine.");
      
      // Start simulation directly as fallback
      signalHistoryRef.current = [];
      startAnalysisLoop();
    }
  };

  // Stop camera stream & cancellation
  const stopScannerEngine = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  };

  // Main high-frequency analysis loop (drawing to hidden canvas, sampling, peak indexing)
  const startAnalysisLoop = () => {
    // Cancel any existing loop to prevent background stack
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    const runAnalysisFrame = () => {
      const now = performance.now();
      const elapsed = Math.min(now - lastUpdateTimeRef.current, 100); // Guard frame skips
      lastUpdateTimeRef.current = now;

      let processedSignalValue = 120; // Default median value

      if (mode === "optical") {
        // Optical PPG capture from camera
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video && canvas && video.readyState === video.HAVE_CURRENT_DATA) {
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            // Draw video preview sub-sampled to the processor board
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imgData.data;

            let totalRed = 0;
            let totalGreen = 0;
            let totalCount = 0;

            // Sample pixels on a quick intervals
            for (let i = 0; i < data.length; i += 16) {
              totalRed += data[i];       // Red
              totalGreen += data[i+1];   // Green
              totalCount++;
            }

            const averageRed = totalCount > 0 ? totalRed / totalCount : 0;
            const averageGreen = totalCount > 0 ? totalGreen / totalCount : 0;

            // We assess contact coverage. In true capillary blood mapping, 
            // the pixel density shifts to heavily red-dominant, and absolute brightness saturates.
            // A typical fingertip fully covering the camera results in red dominance: (AverageRed > 80 && AverageRed / (AverageGreen + 1) > 1.8)
            const redDifferenceIndexValue = averageGreen > 0 ? (averageRed / averageGreen) : 0;
            setRedDominanceIndex(Number(redDifferenceIndexValue.toFixed(2)));

            const isCovered = averageRed > 70 && redDifferenceIndexValue > 1.6;
            setIsFingerPlaced(isCovered);

            if (isCovered) {
              // Skin-perfusion signals are carried in the variation of red light absorption.
              // We use averageRed directly as the signal index.
              processedSignalValue = averageRed;
            } else {
              processedSignalValue = 0; // zero signal when contact is lost
            }
          }
        } else {
          processedSignalValue = 0;
        }
      } else {
        // High fidelity dicrotic simulator model
        setIsFingerPlaced(true); // Always placed in simulation
        setRedDominanceIndex(3.45); // Ideal emulated blood density

        // Speed mapping based on BPM
        const bps = simTargetBpm / 60;
        simPhaseRef.current += (elapsed / 1000) * bps * 2 * Math.PI;
        const phase = simPhaseRef.current % (2 * Math.PI);

        // Clinical PPG morphology includes a steep systolic rise, dicrotic notch, and diastolic decay
        const systolicRise = Math.sin(phase);
        const dicroticNotch = 0.35 * Math.sin(phase * 2 - 1.25);
        const baseWave = systolicRise + dicroticNotch;

        // Incorporate white noise sliders
        const randomFluctuation = (Math.random() - 0.5) * (simNoise / 100) * 1.5;

        // Scale to a nice 8-bit dynamic value range
        processedSignalValue = 130 + baseWave * 30 + randomFluctuation * 25;
      }

      // Add signal entry to cyclic buffer
      const newEntry: BrightnessEntry = {
        val: processedSignalValue,
        matchesPeak: false,
        time: now
      };

      const history = [...signalHistoryRef.current, newEntry];
      
      // Keep trailing 5 seconds of historical signal metrics (150 frames @ 30fps)
      if (history.length > 155) {
        history.shift();
      }

      // Run advanced real-time cardiac signal peak detector
      const processedHistory = executePeakAnalysis(history);
      signalHistoryRef.current = processedHistory;

      // Render scrolling pulse telemetry on the visual plotter canvas
      drawPlotterWave(processedHistory);

      // Loop frame recursively
      animationFrameRef.current = requestAnimationFrame(runAnalysisFrame);
    };

    animationFrameRef.current = requestAnimationFrame(runAnalysisFrame);
  };

  // Double-pass local maxima peak-finder with medical timings filters
  const executePeakAnalysis = (buffer: BrightnessEntry[]) => {
    if (buffer.length < 15) return buffer;

    // Hard-reset peak labels to recalculate dynamically over sliding buffer
    for (let i = 0; i < buffer.length; i++) {
      buffer[i].matchesPeak = false;
    }

    // Capture local peak indices
    const peaks: number[] = [];
    const localRadius = 4; // Check 4 frames ahead and behind

    for (let i = localRadius; i < buffer.length - localRadius; i++) {
      const currentVal = buffer[i].val;
      if (currentVal < 40) continue; // Noise filter for low signals

      let isLocalMaxima = true;
      for (let j = i - localRadius; j <= i + localRadius; j++) {
        if (j !== i && buffer[j].val > currentVal) {
          isLocalMaxima = false;
          break;
        }
      }

      if (isLocalMaxima) {
        const lastPeakIndex = peaks[peaks.length - 1];
        const lastPeakTime = lastPeakIndex !== undefined ? buffer[lastPeakIndex].time : 0;
        const timeDelta = buffer[i].time - lastPeakTime;

        // Cardiac timings filter: reject peak if under 315ms (equivalent to absolute human limit of 190 BPM)
        if (peaks.length === 0 || timeDelta > 315) {
          
          // Verify signal amplitude variance to block minor ripples
          const leftInterval = buffer.slice(Math.max(0, i - 10), i);
          const leftMin = leftInterval.length > 0 ? Math.min(...leftInterval.map(p => p.val)) : 0;
          const amplitudeContrast = currentVal - leftMin;

          if (amplitudeContrast > 1.8) {
            peaks.push(i);
            buffer[i].matchesPeak = true;
          }
        }
      }
    }

    // Convert peak spacing list into realtime BPM metrics
    if (peaks.length >= 2) {
      const firstPeakTime = buffer[peaks[0]].time;
      const lastPeakTime = buffer[peaks[peaks.length - 1]].time;
      const durationMs = lastPeakTime - firstPeakTime;

      if (durationMs > 1000) {
        const peakCount = peaks.length;
        // Spontaneous rhythm calculation: (peaks - 1) beats over duration converted to minutes
        const instantBpm = ((peakCount - 1) / (durationMs / 60000));

        if (instantBpm >= 45 && instantBpm <= 195) {
          // Stable moving average filter to smooth outliers
          setBpm(prev => {
            let nextBpmVal = 0;
            if (prev === 0) {
              nextBpmVal = Math.round(instantBpm);
            } else {
              nextBpmVal = Math.round(prev * 0.82 + instantBpm * 0.18);
            }

            // Fire onBpmCalculated callback if it changes
            if (stableBpmRef.current !== nextBpmVal) {
              stableBpmRef.current = nextBpmVal;
              if (onBpmCalculated) {
                onBpmCalculated(nextBpmVal);
              }
            }
            return nextBpmVal;
          });

          // Compute pulse cadence rhythm intervals consistency score (Heart Rate Variability index)
          let deviationSum = 0;
          const intervals: number[] = [];
          
          for (let idx = 1; idx < peaks.length; idx++) {
            intervals.push(buffer[peaks[idx]].time - buffer[peaks[idx - 1]].time);
          }

          if (intervals.length > 0) {
            const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
            const variance = intervals.reduce((sum, val) => sum + Math.abs(val - avgInterval), 0) / intervals.length;
            deviationSum = variance;
          }

          // Compute confidence output (higher consistency and red dominance yields ~99%)
          const signalPenetrationFactor = mode === "optical" ? Math.min(10, Math.max(0, redDominanceIndex - 1.5) * 8) : 10;
          const calculatedConfidence = Math.max(
            35,
            Math.min(99, Math.round(100 - deviationSum * 0.65 - (mode === "optical" ? (10 - signalPenetrationFactor) : 0)))
          );
          setConfidence(calculatedConfidence);

          // Update helper guidelines dynamically
          if (mode === "optical") {
            if (calculatedConfidence > 80) {
              setStatusText("Optic heart rhythm locked. Signal stream is clear and calibrated.");
            } else {
              setStatusText("Contact established, but minor telemetry noise detected. Remain perfectly still.");
            }
          }
        }
      }
    } else {
      // Waiting for enough peaks
      if (mode === "optical" && !isFingerPlaced) {
        setStatusText("Lens exposed. Fully cover rear camera and flashlight with your pointer fingertip.");
      } else {
        setStatusText("Acquiring arterial biometric pulses... Calibration in progress.");
      }
    }

    return buffer;
  };

  // Render highly responsive, medical-themed pulse waveform graph on plotter canvas
  const drawPlotterWave = (buffer: BrightnessEntry[]) => {
    const canvas = graphCanvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear canvas with deep slate black backing
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, width, height);

    // Draw horizontal timeline helper grids
    ctx.strokeStyle = "rgba(51, 65, 85, 0.2)";
    ctx.lineWidth = 1;
    for (let y = height / 4; y < height; y += height / 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Draw vertical pulse metrics grids
    for (let x = width / 10; x < width; x += width / 10) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    if (buffer.length < 2) return;

    // Detect signal bounds across the window to automatically center & scale the wave form
    const values = buffer.map(p => p.val);
    const maxVal = Math.max(...values, 160);
    const minVal = Math.min(...values, 60);
    const spread = Math.max(10, maxVal - minVal);

    // Draw PPG signal trace wave
    ctx.beginPath();
    ctx.lineWidth = 2.5;
    
    // Dynamic gradient trace representing arterial oxygenation pressure rise
    const traceGradient = ctx.createLinearGradient(0, 0, width, 0);
    traceGradient.addColorStop(0, "rgba(6, 182, 212, 0.15)"); // cyan fade out on tail
    traceGradient.addColorStop(0.6, "rgba(6, 182, 212, 0.85)"); // cyan active body
    traceGradient.addColorStop(1, "rgba(239, 68, 68, 1)");     // red action peak on head

    ctx.strokeStyle = traceGradient;

    for (let i = 0; i < buffer.length; i++) {
      const entry = buffer[i];
      // Map index to horizontal grid sequence
      const x = (i / (buffer.length - 1)) * width;
      // Map value to vertical height representation
      const normalizedValue = (entry.val - minVal) / spread;
      const y = height - 10 - normalizedValue * (height - 20);

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    // Mark peaks (heartbeats) with beautiful glowing neon ruby indicators
    for (let i = 0; i < buffer.length; i++) {
      const entry = buffer[i];
      if (entry.matchesPeak) {
        const x = (i / (buffer.length - 1)) * width;
        const normalizedValue = (entry.val - minVal) / spread;
        const y = height - 10 - normalizedValue * (height - 20);

        // Neon core
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, 2 * Math.PI);
        ctx.fill();

        // Neon glow ring
        ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
  };

  return (
    <div id="wrapper-web-ppg-scanner" className={`bg-slate-900/90 border border-slate-800 rounded-xl p-5 shadow-2xl backdrop-blur-md max-w-xl mx-auto text-white select-none ${className}`}>
      {/* Header telemetry tag */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-3.5 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/25">
            <Heart className={`h-4.5 w-4.5 text-red-500 ${isActive && isFingerPlaced ? "animate-[pulse_0.8s_infinite]" : ""}`} />
          </div>
          <div>
            <h3 className="font-sans font-bold text-sm tracking-wide text-white">Optical Vital PPG Scanner</h3>
            <p className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Plethysmography Sensor Board</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`inline-block w-2 h-2 rounded-full ${isActive ? "bg-emerald-500 animate-pulse shadow-[0_0_8px_#10b981]" : "bg-slate-600"}`} />
          <span className="font-mono text-[9px] uppercase tracking-wider text-slate-400">
            {isActive ? "Telemetry Active" : "Sensor Offline"}
          </span>
        </div>
      </div>

      {/* Main Grid View */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        
        {/* Left Side: Camera Aperture Box / Scanner Target Container */}
        <div className="relative flex flex-col justify-between p-4 bg-slate-950/80 border border-slate-800/80 rounded-lg min-h-[200px] overflow-hidden">
          
          {/* Invisible Processing Canvas for pixels math */}
          <canvas ref={canvasRef} width="40" height="30" className="hidden" />
          
          {/* Active webcam preview (extremely small, cropped, or masked like medical tool) */}
          <div className="absolute inset-0 bg-slate-950 flex items-center justify-center overflow-hidden">
            {mode === "optical" && isActive ? (
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover opacity-60 filter saturate-150 contrast-125"
                style={{ transform: "scaleX(-1)" }} // mirror for user comfort
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-center p-4">
                <div className={`p-4 rounded-full border border-slate-800 bg-slate-900/60 mb-2 ${isActive ? "animate-pulse" : ""}`}>
                  {mode === "optical" ? (
                    <Camera className="h-7 w-7 text-slate-500" />
                  ) : (
                    <Activity className="h-7 w-7 text-cyan-500" />
                  )}
                </div>
                <p className="text-xs font-medium text-slate-400">
                  {isActive 
                    ? (mode === "optical" ? "Initializing lens preview..." : "Interactive Emulation Active")
                    : "Sensor stands offline."
                  }
                </p>
              </div>
            )}

            {/* Glowing red scanner beam filter if scanning with contact */}
            {isActive && isFingerPlaced && (
              <div className="absolute inset-0 pointer-events-none bg-red-600/10 animate-[pulse_2s_infinite] border-2 border-red-500/30" />
            )}
          </div>

          {/* Floated overlays inside preview box to make it look extremely state-of-the-art */}
          <div className="relative z-10 w-full flex justify-between items-start pointer-events-none">
            <span className="font-mono text-[8px] uppercase px-1.5 py-0.5 rounded bg-slate-900/90 text-cyan-400 border border-cyan-500/20">
              Aperture Mode: {mode.toUpperCase()}
            </span>
            {isActive && mode === "optical" && (
              <span className={`font-mono text-[8px] uppercase px-1.5 py-0.5 rounded border ${
                isFingerPlaced 
                  ? "bg-emerald-950/90 text-emerald-400 border-emerald-500/20" 
                  : "bg-amber-950/90 text-amber-500 border-amber-500/20"
              }`}>
                {isFingerPlaced ? "Contact Secured" : "Contact Missing"}
              </span>
            )}
          </div>

          <div className="relative z-10 w-full mt-auto pt-8 flex items-end justify-between pointer-events-none">
            {isActive && mode === "optical" && (
              <div className="font-mono text-[9px] text-slate-300 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
                <span className="text-slate-500 mr-1 animate-pulse">●</span> Red Dominance:{" "}
                <span className={isFingerPlaced ? "text-red-400 font-bold" : "text-amber-500"}>
                  {redDominanceIndex}
                </span>
              </div>
            )}
            
            {mode === "optical" && torchSupported && isActive && (
              <div className="flex items-center gap-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 px-1.5 py-0.5 rounded text-[8px] font-mono">
                <Zap className="h-3 w-3 fill-amber-400" />
                <span>Torch On</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Biometric Reading Metrics View */}
        <div className="flex flex-col justify-between bg-slate-950/60 border border-slate-900 rounded-lg p-4">
          
          {/* Main Heart Rate Value readout */}
          <div>
            <div className="text-[9.5px] font-mono uppercase text-slate-500 tracking-wider">Computed Heart Spikes</div>
            <div className="flex items-baseline gap-2 mt-1">
              <span id="bpm-readout-value" className="text-5xl font-sans font-black text-rose-500 tracking-tighter drop-shadow-[0_0_15px_rgba(239,68,68,0.2)]">
                {bpm > 0 ? bpm : "--"}
              </span>
              <span className="text-xs font-mono text-slate-400">BPM</span>
            </div>
          </div>

          {/* Signal Integrity rating bar */}
          <div className="my-3.5">
            <div className="flex justify-between items-center text-[9px] font-mono uppercase mb-1">
              <span className="text-slate-500">Rhythm Confidence</span>
              <span className={confidence > 75 ? "text-emerald-400" : confidence > 50 ? "text-amber-400" : "text-rose-400"}>
                {isActive && bpm > 0 ? `${confidence}%` : "0%"}
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-800/40">
              <div 
                className={`h-full transition-all duration-500 ${
                  confidence > 75 ? "bg-emerald-500" : confidence > 50 ? "bg-amber-500" : "bg-rose-500"
                }`}
                style={{ width: isActive && bpm > 0 ? `${confidence}%` : "0%" }}
              />
            </div>
          </div>

          {/* Quick instructions/actions */}
          <div className="text-[10px] leading-relaxed text-slate-400 border-t border-slate-900 pt-3 flex gap-2">
            <Info className="h-3.5 w-3.5 text-cyan-500 shrink-0 mt-0.5" />
            <span className="select-text">
              {isActive 
                ? (isFingerPlaced 
                    ? "Biometric scan active. Keep steady for 4-5 seconds to fully lock cardiac cadence averages."
                    : "Gently cover your phone/webcam lens entirely. Move slightly until 'Finger Contact' changes to SECURED."
                  )
                : "Initialize the sensor below to read vascular expansion. Supported on HTTPS enabled clients with rear camera configurations."
              }
            </span>
          </div>
        </div>
      </div>

      {/* Heart rate real-time Oscilloscope Grid Plotter */}
      <div className="mt-4 relative bg-slate-950 border border-slate-900 rounded-lg p-1">
        <canvas 
          ref={graphCanvasRef} 
          width="480" 
          height="110" 
          className="w-full h-[110px] block rounded-md"
        />
        <div className="absolute top-2.5 right-3 pointer-events-none flex items-center gap-1 bg-slate-950/80 px-1.5 py-0.5 rounded border border-slate-800 text-[8px] font-mono text-slate-400">
          <Activity className="h-3 w-3 text-cyan-400 animate-pulse" />
          <span>REALTIME PPG WAVEFORM</span>
        </div>
      </div>

      {/* Diagnostic / Helper Status text */}
      <div className="mt-3.5 px-3 py-2 border border-slate-800/80 bg-slate-950/40 rounded-lg flex items-center gap-2 text-xs">
        <div className={`p-1.5 rounded bg-slate-900 ${isActive && isFingerPlaced ? "text-cyan-400" : "text-slate-500"}`}>
          <Sliders className="h-3.5 w-3.5" />
        </div>
        <p className="text-slate-300 font-mono text-[10.5px] truncate select-text">
          <strong className="text-cyan-500 mr-1">&gt;</strong> {statusText}
        </p>
      </div>

      {/* Control Panel Action Buttons */}
      <div className="mt-4 pt-3.5 border-t border-slate-800 grid grid-cols-2 md:grid-cols-4 gap-2.5 items-center">
        
        {/* Toggle Mode Segmented Controller */}
        <div className="col-span-2 flex border border-slate-800 rounded-lg overflow-hidden bg-slate-950 p-0.5">
          <button
            id="control-mode-optical"
            type="button"
            onClick={() => {
              if (isActive) stopScannerEngine();
              setMode("optical");
              setIsActive(false);
              setBpm(0);
              setConfidence(0);
              setStatusText("Switched to optical back camera scan mode. Click Initialize below.");
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded font-mono text-[9px] uppercase tracking-wider transition-all duration-200 ${
              mode === "optical" 
                ? "bg-slate-800 text-white shadow-inner font-bold" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Web PPG Cam</span>
          </button>
          
          <button
            id="control-mode-simulation"
            type="button"
            onClick={() => {
              if (isActive) stopScannerEngine();
              setMode("simulation");
              setIsActive(false);
              setBpm(0);
              setConfidence(0);
              setStatusText("Clinical emulation selected. Synthesizes ideal cardiac plethysmogram waves.");
            }}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded font-mono text-[9px] uppercase tracking-wider transition-all duration-200 ${
              mode === "simulation" 
                ? "bg-slate-800 text-white shadow-inner font-bold" 
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            <span>Simulate</span>
          </button>
        </div>

        {/* Live Simulator quick sliders */}
        <div className="col-span-2 flex items-center gap-2 border border-slate-800 bg-slate-950/40 rounded-lg p-2 h-full">
          {mode === "simulation" ? (
            <div className="w-full flex flex-col justify-center">
              <div className="flex justify-between items-center text-[8.5px] font-mono text-slate-500 uppercase">
                <span>Target Rate</span>
                <span className="text-cyan-400 font-bold">{simTargetBpm} BPM</span>
              </div>
              <input
                id="slider-sim-bpm"
                type="range"
                min="45"
                max="160"
                value={simTargetBpm}
                onChange={(e) => setSimTargetBpm(Number(e.target.value))}
                className="w-full accent-cyan-500 h-1 rounded-lg bg-slate-800 cursor-pointer mt-1"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2 text-slate-500">
              <Sparkles className="h-4 w-4 text-slate-600 shrink-0" />
              <p className="text-[8.5px] font-mono leading-tight select-text">
                Direct camera pixel red perfusion capture feed.
              </p>
            </div>
          )}
        </div>

        {/* Master Control trigger Button */}
        <button
          id="btn-master-ppg-toggle"
          type="button"
          onClick={handleToggleScanner}
          className={`col-span-4 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg font-mono text-xs uppercase tracking-wider transition-all duration-300 cursor-pointer ${
            isActive 
              ? "bg-slate-950 border border-red-500/30 hover:border-red-400 text-red-500 hover:text-red-400 hover:bg-red-950/10 hover:shadow-[0_0_15px_rgba(239,68,68,0.1)]" 
              : "bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white shadow-[0_0_20px_rgba(220,38,38,0.3)] hover:shadow-[0_0_25px_rgba(220,38,38,0.55)]"
          }`}
        >
          {isActive ? (
            <>
              <Square className="h-3.5 w-3.5 fill-current" />
              <span>Deactivate Vital Sensor</span>
            </>
          ) : (
            <>
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Activate Vital Scanner</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
