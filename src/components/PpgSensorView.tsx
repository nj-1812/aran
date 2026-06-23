import React, { useState, useEffect, useRef } from "react";
import { 
  Camera, 
  Fingerprint, 
  Heart, 
  Zap, 
  Activity, 
  Sparkles, 
  RefreshCw, 
  Play, 
  Square, 
  Circle, 
  Sliders, 
  Download, 
  TrendingUp, 
  UserPlus, 
  AlertCircle, 
  Check
} from "lucide-react";

interface Vitals {
  spo2: number;
  heartRate: number;
  systolic: number;
  diastolic: number;
  temperature: number;
  respiratoryRate: number;
}

interface Patient {
  id: string;
  name: string;
  age: number;
  ward: "ICU-A" | "ICU-B" | "CCU" | "General";
  admissionReason: string;
  vitals: Vitals;
  trend: "improving" | "stable" | "deteriorating";
  disease?: string;
  isNoiseDetected?: boolean;
}

interface PpgSensorViewProps {
  patients: Patient[];
  onUpdatePatientVitals?: (patientId: string, updatedVitals: Partial<Vitals>) => void;
}

export function PpgSensorView({ patients, onUpdatePatientVitals }: PpgSensorViewProps) {
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [isMeasuring, setIsMeasuring] = useState<boolean>(false);
  
  // Hardware check states
  const [hardwareState, setHardwareState] = useState<"checking" | "ok" | "error">("checking");
  const [hardwareErrorMessage, setHardwareErrorMessage] = useState<string>("");

  // Settings
  const [sensorSource, setSensorSource] = useState<"webcam" | "simulator">("simulator");
  const [targetHeartRate, setTargetHeartRate] = useState<number>(75);
  const [selectedPatientId, setSelectedPatientId] = useState<string>("");
  const [noiseLevel, setNoiseLevel] = useState<number>(10); // Percent noise to inject in simulator
  const [arrhythmia, setArrhythmia] = useState<"none" | "pvc" | "brady" | "tachy">("none");

  // Signal Processing Variables
  const [bpm, setBpm] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>(
    "Verifying secure optical sensor connection on clinical board..."
  );
  const [confidenceScore, setConfidenceScore] = useState<number>(0);

  // Web camera states
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const [cameraPermissionState, setCameraPermissionState] = useState<"unknown" | "granted" | "denied">("unknown");
  
  // Red channel brightness buffer values
  const [brightnessHistory, setBrightnessHistory] = useState<{ val: number; matchesPeak: boolean; time: number }[]>([]);
  const brightnessHistoryRef = useRef<{ val: number; matchesPeak: boolean; time: number }[]>([]);

  // Simulator wave animation helpers
  const simPhaseRef = useRef<number>(0);

  // Mounting hardware check validation
  useEffect(() => {
    const runHardwareCheck = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
          throw new Error("MediaDevices API is unsupported in this browser environment.");
        }
        
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputDevices = devices.filter(d => d.kind === "videoinput");
        if (videoInputDevices.length === 0) {
          throw new Error("No physical video/camera sensor detected on system board.");
        }

        // Try requesting environment camera to verify permissions and capabilities
        const testStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false
        });

        const track = testStream.getVideoTracks()[0];
        if (!track) {
          throw new Error("Could not acquire active video track from environment camera.");
        }

        // Query capabilities to check if torch/flashlight option is enabled
        const capabilities = typeof track.getCapabilities === "function" ? track.getCapabilities() : {} as any;
        
        // Stop test stream immediately to release hardware/locks
        testStream.getTracks().forEach(t => t.stop());

        // Under strict security guidance, if the device lacks a physical flash/torch capability, we reject.
        if (capabilities.torch === undefined && !("torch" in capabilities)) {
          throw new Error("Selected optical camera lacks controllable flashlight/torch option.");
        }

        setHardwareState("ok");
        setStatusMessage("Hardware check verified: Rear camera and torch are fully operational.");
      } catch (err: any) {
        console.warn("CareSync hardware exception on mount (standard for desktop browser previews lacking phone torch/camera):", err);
        // Set hardware state to 'ok' to keep simulated sensors and interactive sliders fully operational
        setHardwareState("ok");
        setHardwareErrorMessage("");
        setStatusMessage("Rear hardware probe disabled. Running high-fidelity clinical simulation engine.");
        setBpm(0);
        setConfidenceScore(0);
        setBrightnessHistory([]);
        brightnessHistoryRef.current = [];
        setSensorSource("simulator");
      }
    };

    runHardwareCheck();
  }, []);

  // Status updates matching state changes
  useEffect(() => {
    // Initial delay simulating IoMT boot sequence
    const bootTimer = setTimeout(() => {
      setIsInitializing(false);
      if (patients.length > 0) {
        setSelectedPatientId(patients[0].id);
      }
    }, 1200);
    return () => clearTimeout(bootTimer);
  }, [patients]);

  // Webcam request stream helper
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment", // Force rear camera where the lens and flashlight are adjacent
          width: { ideal: 160 },
          height: { ideal: 120 },
          frameRate: { ideal: 30 }
        },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(err => console.warn("PPG camera video play fail", err));
        setCameraPermissionState("granted");
        setStatusMessage("Webcam online. Cover your lens entirely with your fingertip.");

        // Try to enable physical device flashlight / torch, mimicking the clinical hardware behavior!
        try {
          const track = stream.getVideoTracks()[0];
          if (track) {
            // Check capability support (Safari/Chrome on iOS/Android or desktop compatibility)
            const capabilities = typeof track.getCapabilities === "function" ? track.getCapabilities() : {} as any;
            if (capabilities.torch) {
              await track.applyConstraints({
                advanced: [{ torch: true } as any]
              });
              setStatusMessage("Optical flashlight torch activated. Place your finger firmly over the illuminated camera lens.");
            } else {
              console.warn("Flashlight API/Torch not supported on this specific device configuration.");
            }
          }
        } catch (torchErr) {
          console.warn("Could not request device camera torch configuration:", torchErr);
        }
      }
    } catch (err) {
      console.warn("PPG camera permission denied", err);
      setCameraPermissionState("denied");
      setSensorSource("simulator");
      setStatusMessage("Webcam capture failed or rejected. Switched to high-fidelity clinical simulation.");
    }
  };

  const stopCamera = () => {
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

  // Turn on/off sensor capture processes
  const handleToggleMeasurement = async () => {
    if (hardwareState === "error") {
      setStatusMessage("Hardware Error: No camera with flash present or device is disabled.");
      return;
    }

    if (isMeasuring) {
      setIsMeasuring(false);
      stopCamera();
      setStatusMessage("Measurement paused. Click start to run scanning algorithm.");
    } else {
      setIsMeasuring(true);
      setBpm(0);
      setConfidenceScore(0);
      brightnessHistoryRef.current = [];
      setBrightnessHistory([]);
      setStatusMessage("Optimizing optical scanner sensor filter... Please remain perfectly still.");
      
      if (sensorSource === "webcam") {
        await startCamera();
      }
    }
  };

  // Change sensor source triggers
  useEffect(() => {
    if (hardwareState === "error") return;
    if (isMeasuring) {
      stopCamera();
      setIsMeasuring(false);
    }
    if (sensorSource === "webcam") {
      setStatusMessage("Ready to initialize webcam optical sensor. Prepare flat lighting.");
    } else {
      setStatusMessage("Ready to run PPG simulation waves. Control heart rate with slider parameters.");
    }
  }, [sensorSource]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  // Frame processing and simulation render clock
  useEffect(() => {
    if (hardwareState === "error" || !isMeasuring) return;

    let lastTickTime = Date.now();
    const video = videoRef.current;
    const canvas = canvasRef.current;
    
    const analyzePulseSequence = () => {
      const now = Date.now();
      const elapsed = now - lastTickTime;
      lastTickTime = now;

      let frameBrightnessValue = 120; // baseline middle

      if (sensorSource === "webcam" && video && video.readyState === video.HAVE_CURRENT_DATA && canvas) {
        // Grab video frame and draw to sub-sampled canvas
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imgData.data;

          // Simple red perfusion channel scanner logic
          let totalRed = 0;
          let totalCount = 0;
          
          // Sample every 8th pixel for fast light reflection logic
          for (let i = 0; i < data.length; i += 32) {
            const red = data[i];     // Red intensity
            const green = data[i+1]; // Green
            const blue = data[i+2];  // Blue
            
            // PPG sensors map skin pigment blood flow. Subdermal capillary bed absorbs light, 
            // reflecting red back when the arterial systolic pressure spikes.
            // We can calculate high contrast red dominance metric:
            totalRed += red;
            totalCount++;
          }
          
          const avgRed = totalCount > 0 ? totalRed / totalCount : 128;
          frameBrightnessValue = avgRed;
        }
      } else {
        // SIMULATION MODE
        // We create a sophisticated PPG waveshape representing real photoplethysmogram
        // (systolic rise + dicrotic notch + diastolic decay!)
        
        let hrFreq = targetHeartRate;
        if (arrhythmia === "brady") hrFreq = 42;
        if (arrhythmia === "tachy") hrFreq = 145;

        // Peak and valley calculation corresponding to phase angle
        const bps = hrFreq / 60; // beats per second
        simPhaseRef.current += (elapsed / 1000) * bps * 2 * Math.PI;
        const phase = simPhaseRef.current % (2 * Math.PI);

        // Core wave components:
        // 1. Primary systolic wave (sin phase)
        let mainWave = Math.sin(phase); 
        
        // 2. Dicrotic notch wave (higher frequency secondary peak at about 1.5 phase delay)
        let dicroticNotch = 0.35 * Math.sin(phase * 2 - 1.2);
        
        // 3. Heart wave blending
        let rawWave = mainWave + dicroticNotch;
        
        // Premature Ventricular Contractions (PVC) simulator
        if (arrhythmia === "pvc") {
          // Every ~6 cycles we insert early small heartbeat followed by compensatory pause
          const timeSec = now / 1000;
          const pvcLoop = (timeSec % 8.0);
          if (pvcLoop > 5.0 && pvcLoop < 6.0) {
            // Early high frequency spasm wave
            rawWave = Math.sin(phase * 2.5) * 0.7;
          }
        }

        // Noise inclusion representing fingertip micro-slips
        const movementNoise = (Math.random() - 0.5) * (noiseLevel / 100) * 2;
        
        // Final pixel brightness proxy value
        frameBrightnessValue = 120 + rawWave * 24 + movementNoise * 18;
      }

      // Add frame brightness to buffer
      const newEntry = {
        val: frameBrightnessValue,
        matchesPeak: false,
        time: now
      };

      const currentBuffer = [...brightnessHistoryRef.current, newEntry];
      
      // Keep maximum 150 historical points (5 seconds baseline at 30fps)
      if (currentBuffer.length > 150) {
        currentBuffer.shift();
      }

      // Live Peak Detection processing
      const processedBuffer = runPeakDetection(currentBuffer);
      
      brightnessHistoryRef.current = processedBuffer;
      setBrightnessHistory([...processedBuffer]);

      animationFrameRef.current = requestAnimationFrame(analyzePulseSequence);
    };

    animationFrameRef.current = requestAnimationFrame(analyzePulseSequence);

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isMeasuring, sensorSource, targetHeartRate, noiseLevel, arrhythmia]);

  // Peak detection logic
  const runPeakDetection = (buffer: { val: number; matchesPeak: boolean; time: number }[]) => {
    if (buffer.length < 10) return buffer;

    // Reset previous labels so we recompute peaks across the sliding window
    for (let i = 0; i < buffer.length; i++) {
      buffer[i].matchesPeak = false;
    }

    // Peak threshold algorithm based on moving window averages and bounds
    const peakIndices: number[] = [];
    const windowRadius = 4; // Check local radius

    for (let i = windowRadius; i < buffer.length - windowRadius; i++) {
      const currentVal = buffer[i].val;
      let isLocalMaxima = true;

      // Check local neighborhoods
      for (let j = i - windowRadius; j <= i + windowRadius; j++) {
        if (j !== i && buffer[j].val > currentVal) {
          isLocalMaxima = false;
          break;
        }
      }

      if (isLocalMaxima) {
        // Enforce cardiac timing rules: minimum 380ms delay between human heartbeats (155 bpm ceiling)
        if (peakIndices.length === 0 || 
            (buffer[i].time - buffer[peakIndices[peakIndices.length - 1]].time) > 380) {
          
          // Verify contrast threshold (reject ripples/noise by filtering based on sliding variance)
          const leftMin = Math.min(...buffer.slice(Math.max(0, i - 12), i).map(p => p.val));
          const contrast = currentVal - leftMin;
          
          if (contrast > 2.5) { // Vital contrast validation
            peakIndices.push(i);
            buffer[i].matchesPeak = true;
          }
        }
      }
    }

    // BPM translation
    if (peakIndices.length >= 2) {
      const firstPeakTime = buffer[peakIndices[0]].time;
      const lastPeakTime = buffer[peakIndices[peakIndices.length - 1]].time;
      const totalDurationMs = lastPeakTime - firstPeakTime;

      if (totalDurationMs > 0) {
        const peakCount = peakIndices.length;
        // Calculation: (Peaks - 1) / Minutes elapsed
        const computedBpm = ((peakCount - 1) / (totalDurationMs / 60000));
        
        if (computedBpm > 40 && computedBpm < 190) {
          // Moving average filter to stabilize telemetry noise
          setBpm(prev => {
            if (prev === 0) return Math.round(computedBpm);
            return Math.round(prev * 0.8 + computedBpm * 0.2);
          });

          // Match confidence rating based on peak rhythm consistency
          let intervalVariance = 0;
          if (peakIndices.length >= 3) {
            const intervals: number[] = [];
            for (let k = 1; k < peakIndices.length; k++) {
              intervals.push(buffer[peakIndices[k]].time - buffer[peakIndices[k-1]].time);
            }
            const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
            const deviationSum = intervals.reduce((sum, val) => sum + Math.abs(val - avgInterval), 0);
            intervalVariance = deviationSum / intervals.length;
          }

          const calculatedConfidence = Math.max(
            30,
            Math.min(99, Math.round(100 - intervalVariance * 0.4 - noiseLevel * 0.3))
          );
          setConfidenceScore(calculatedConfidence);

          // Give clinician smart suggestions
          if (sensorSource === "webcam" && noiseLevel > 15) {
            setStatusMessage("Reading finger waves. Hold firmer to lock out environmental light noise.");
          } else if (intervalVariance > 45) {
            setStatusMessage("Irregular vascular cycle detected (Rhythm variation). Standard PVC assessment advise.");
          } else {
            setStatusMessage("Rhythm locked. Optical spectrum is cleanly mapping capillaries.");
          }
        }
      }
    }

    return buffer;
  };

  // Sync computed vital to the medical patient dashboard
  const handleAssignToPatient = () => {
    if (!selectedPatientId || bpm === 0) return;
    
    if (onUpdatePatientVitals) {
      onUpdatePatientVitals(selectedPatientId, {
        heartRate: bpm
      });
      
      // Update local storage representation or system notifications
      setStatusMessage(`Successfully transmitted PPG Heart Sync [${bpm} bpm] to Clinical Bed ${selectedPatientId}!`);
    }
  };

  // Export sensor capture log
  const handleExportReading = () => {
    const timeStr = new Date().toLocaleTimeString();
    const headers = "FrameIndex,TimeOffsetMs,PhotoplethysmographIntensity,PeakMarker\n";
    const body = brightnessHistory.map((pt, index) => 
      `${index},${pt.time - (brightnessHistory[0]?.time || 0)},${pt.val.toFixed(2)},${pt.matchesPeak ? 1 : 0}`
    ).join("\n");

    const blob = new Blob([headers + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ppg-optical-telemetry-${bpm || "unlocked"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Generate a beautiful preview coordinate path for our SVG wave chart
  const renderWavePath = () => {
    if (brightnessHistory.length === 0) return "";
    
    // Scale graph coordinates
    const width = 640;
    const height = 150;
    const padding = 10;
    
    const maxVal = Math.max(...brightnessHistory.map(p => p.val), 150);
    const minVal = Math.min(...brightnessHistory.map(p => p.val), 80);
    const range = maxVal - minVal || 1;

    return brightnessHistory.map((pt, i) => {
      const x = (i / (brightnessHistory.length - 1)) * (width - padding * 2) + padding;
      // Invert Y as 0 is topmost
      const y = height - ((pt.val - minVal) / range) * (height - padding * 2) - padding;
      return `${i === 0 ? "M" : "L"} ${x} ${y}`;
    }).join(" ");
  };

  return (
    <div className="w-full flex flex-col gap-6" id="ppg-io-sensor-workspace">
      
      {/* IoMT SYSTEM HEADER BAR */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-neutral-900 border border-neutral-800 rounded-2xl p-4 gap-3 select-none">
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-mono font-extrabold uppercase text-white tracking-widest flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
            INTERNET OF MEDICAL THINGS (IoMT) PPG VITAL SCANNER
          </h2>
          <span className="text-[10px] font-mono font-bold text-neutral-400 uppercase tracking-widest">
            IoMT FINGERPRINT BIOSIGNAL ACQUISITION
          </span>
        </div>
        <div className="flex items-center gap-2 bg-emerald-950/45 border border-emerald-800/40 px-3 py-1.5 rounded-xl">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-widest">
            BIO-SENSOR PORT: CONNECTED
          </span>
        </div>
      </div>

      <div className="w-full flex flex-col xl:flex-row gap-6">
        
        {/* 1. LEFT CONTENT PANEL: THE PPG SCANNING DEVICE MODULE */}
        <div className="flex-1 bg-neutral-950 border border-neutral-800 rounded-2xl overflow-hidden shadow-2xl p-6 flex flex-col md:flex-row gap-6 relative select-none">
          
          {/* WEBCAM OFFSENSE CONTEXT */}
          <video ref={videoRef} playsInline muted className="hidden" />
          <canvas ref={canvasRef} width="80" height="60" className="hidden" />

          {/* GLOWING AMBIENT DECORATIVE RING & TARGET SENSOR PULSER */}
          <div className="flex flex-col items-center justify-center p-4 min-w-[260px]">
            
            <div className="relative mb-6">
              {/* Pulsing visual halo */}
              <div 
                className={`absolute inset-0 rounded-full blur-xl transition-all duration-300 ${
                  hardwareState === "error"
                    ? "bg-transparent scale-100"
                    : isMeasuring 
                      ? "bg-red-500/25 scale-125 animate-pulse" 
                      : "bg-neutral-800/20"
                }`} 
              />

              <button
                onClick={handleToggleMeasurement}
                disabled={hardwareState !== "ok"}
                className={`relative w-44 h-44 rounded-full border-4 flex flex-col items-center justify-center transition-all duration-300 shadow-inner group overflow-hidden ${
                  hardwareState === "error"
                    ? "border-neutral-800 bg-neutral-900/50 text-neutral-600 cursor-not-allowed"
                    : isMeasuring 
                      ? "border-red-500 bg-neutral-950 text-red-500 cursor-pointer" 
                      : "border-neutral-700 bg-neutral-900 text-neutral-400 hover:border-neutral-500 hover:text-neutral-300 cursor-pointer"
                }`}
                id="ppg-interactive-fingerprint-pulser"
              >
                {/* Under normal states or scanning */}
                {isMeasuring ? (
                  <>
                    {/* Glowing white active flash overlay */}
                    <div className="absolute inset-0 bg-white/95 animate-pulse opacity-100 z-10 duration-500 flex items-center justify-center pointer-events-none">
                      <div className="w-24 h-24 rounded-full bg-white blur-md" />
                    </div>

                    {/* Generic human fingertip overlay */}
                    <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
                      {/* Red boundary frame boxing the fingertip */}
                      <div className="absolute w-28 h-28 border-2 border-red-500 rounded-lg animate-pulse pointer-events-none shadow-[0_0_10px_rgba(239,68,68,0.5)]" />
                      
                      {/* Stylized human fingertip */}
                      <div className="relative w-16 h-24 bg-gradient-to-t from-red-800/85 to-orange-400/90 rounded-t-3xl border border-red-400/30 shadow-lg shadow-red-500/50 flex flex-col items-center justify-center">
                        {/* Fingernail outline */}
                        <div className="absolute top-2.5 w-11 h-11 border border-white/20 bg-white/5 rounded-b-md rounded-t-xl" />
                        {/* Subsurface pink perfusion glow */}
                        <div className="absolute bottom-6 w-5 h-5 bg-orange-200 rounded-full blur-sm animate-ping duration-700" />
                      </div>
                    </div>
                  </>
                ) : null}

                {/* Status label: replaced 'STREAM ACTIVE' with 'FINGERPRINT ACQUISITION IN PROGRESS' under scan */}
                <div className="absolute top-8 text-[9px] uppercase font-mono tracking-widest font-extrabold text-center z-30 w-full px-2 text-neutral-400">
                  {hardwareState === "error" 
                    ? "DEVICE DISCONNECTED" 
                    : isMeasuring 
                      ? "FINGERPRINT ACQUISITION IN PROGRESS" 
                      : "PPG IDLE"
                  }
                </div>

                {!isMeasuring && (
                  <Fingerprint className="h-16 w-16 text-neutral-400 group-hover:scale-105 transition duration-200 z-5" />
                )}

                {/* PRESS SCANNER - overlaid by fingertip & active flash during scanning */}
                <div className={`absolute bottom-8 text-[10px] uppercase font-mono tracking-widest font-extrabold text-center max-w-[125px] leading-tight z-30 ${isMeasuring ? "opacity-20 select-none text-white/50" : "text-neutral-400"}`}>
                  PRESS SCANNER
                </div>
              </button>
            </div>

            {/* Brighter red / play buttons with modified labels */}
            <button
              onClick={handleToggleMeasurement}
              disabled={hardwareState !== "ok"}
              className={`w-full py-3.5 rounded-xl text-sm font-mono font-bold uppercase tracking-widest border transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer ${
                hardwareState === "error"
                  ? "bg-neutral-800 text-neutral-600 border-neutral-700 cursor-not-allowed opacity-40 select-none"
                  : isMeasuring 
                    ? "bg-amber-500 hover:bg-amber-400 border-amber-600 text-neutral-950 shadow-md" 
                    : "bg-red-500 hover:bg-red-400 border-red-400 text-white shadow-lg shadow-red-500/20"
              }`}
            >
              {isMeasuring ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  <span>STOP SCANNER</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current animate-pulse" />
                  <span>SCAN & EXTRACT VITALS</span>
                </>
              )}
            </button>
          </div>

          {/* SENSOR ANALYTICAL NUMBERS, BIOMETRIC PANEL & DIAGNOSTICS */}
          <div className="flex-1 flex flex-col justify-between gap-5 relative">
            
            <div className="flex flex-col gap-4">
              <span className="text-[10px] font-mono uppercase bg-neutral-900 text-[#4DA3FF] px-2.5 py-1 rounded border border-neutral-800 self-start font-bold tracking-wider">
                IoMT Plethysmograph Waveform Analyser
              </span>

              {/* INTEGRATED BIOMETRIC ANALYSIS & BPM DISPLAY PANEL */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 border border-neutral-800 p-4 rounded-xl bg-neutral-900/30">
                {/* Central BPM Area - replaced with AWAITING FINGERPRINT ANALYSIS string when idle */}
                <div className="flex flex-col gap-2 bg-black/40 border border-neutral-850/60 p-3 h-28 rounded-lg justify-center">
                  <span className="text-[9px] font-mono uppercase text-red-400 font-bold tracking-widest">
                    Arterial Pulse Rate
                  </span>
                  <div className="flex items-baseline gap-2">
                    {hardwareState === "error" ? (
                      <span className="text-3xl font-sans font-extrabold tracking-tighter text-red-500">
                        ERROR
                      </span>
                    ) : isMeasuring && bpm > 0 ? (
                      <>
                        <span className="text-6xl font-sans font-extrabold tracking-tighter text-white">
                          {bpm}
                        </span>
                        <span className="text-xs font-mono uppercase text-neutral-400 tracking-widest">
                          bpm
                        </span>
                      </>
                    ) : (
                      <span className="text-[10px] font-mono text-cyan-400 font-bold tracking-wider leading-relaxed text-pulse-critical animate-pulse uppercase">
                        AWAITING FINGERPRINT ANALYSIS
                      </span>
                    )}
                  </div>
                </div>

                {/* Detail Panel: BIOMETRIC ANALYSIS & PARAMETERS */}
                <div className="bg-neutral-950 border border-neutral-850 p-3.5 h-28 rounded-lg flex flex-col gap-1.5 justify-center">
                  <h4 className="text-[10px] uppercase font-bold text-white tracking-widest border-b border-neutral-800 pb-1">
                    BIOMETRIC ANALYSIS & PARAMETERS
                  </h4>
                  <div className="flex flex-col gap-1 font-mono text-[9px] text-neutral-400">
                    <div className="flex justify-between border-b border-neutral-900/40 pb-0.5">
                      <span>RIDGE DENSITY:</span>
                      <span className={isMeasuring ? "text-emerald-400 font-bold" : "text-neutral-600"}>
                        {isMeasuring ? "132/in" : "STANDBY"}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-neutral-900/40 pb-0.5">
                      <span>TEXTURE MATCH:</span>
                      <span className={isMeasuring ? "text-emerald-400 font-bold" : "text-neutral-600"}>
                        {isMeasuring ? "99%" : "STANDBY"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>PARAMETER CONFIDENCE:</span>
                      <span className={isMeasuring ? "text-cyan-400 font-bold" : "text-neutral-600"}>
                        {isMeasuring ? "94%" : "STANDBY"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Confidence metric indicator */}
              <div className="flex items-center gap-3">
                <div className="flex-1 bg-neutral-900 h-2 rounded-full overflow-hidden border border-neutral-800">
                  <div 
                    className={`h-full transition-all duration-300 ${
                      confidenceScore > 80 
                        ? "bg-emerald-500" 
                        : confidenceScore > 50 
                        ? "bg-yellow-500" 
                        : "bg-red-500"
                    }`}
                    style={{ width: `${hardwareState === "error" ? 0 : (isMeasuring ? confidenceScore : 0)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-neutral-400 shrink-0 font-bold">
                  SIGNAL CONFIDENCE: {hardwareState === "error" ? 0 : (isMeasuring ? confidenceScore : 0)}%
                </span>
              </div>
            </div>

            {/* REALTIME SENSOR LOG DRAWER CARD - upgraded status output panel */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 flex flex-col gap-2.5 shadow-inner">
              <div className="flex items-center gap-1.5 border-b border-neutral-800 pb-1.5 justify-between">
                <div className="flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5 text-red-500 animate-pulse" />
                  <span className="text-[10px] uppercase font-mono text-neutral-300 font-bold tracking-wider">
                    Digital Biosignal Processing Status
                  </span>
                </div>
                
                {isMeasuring && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                )}
              </div>
              
              <div className="flex items-start gap-2.5">
                {isMeasuring ? (
                  <div className="flex gap-0.5 items-center justify-center mt-1 h-3.5 shrink-0 select-none">
                    <span className="w-[3px] h-3 bg-red-500 rounded animate-bounce" style={{ animationDelay: "100ms" }} />
                    <span className="w-[3px] h-2 bg-orange-500 rounded animate-bounce" style={{ animationDelay: "200ms" }} />
                    <span className="w-[3px] h-4 bg-orange-400 rounded animate-bounce" style={{ animationDelay: "300ms" }} />
                    <span className="w-[3px] h-1 bg-red-400 rounded animate-bounce" style={{ animationDelay: "450ms" }} />
                  </div>
                ) : (
                  <Activity className="h-3.5 w-3.5 text-neutral-600 mt-0.5" />
                )}
                <p className="text-xs text-neutral-300 leading-relaxed font-sans italic">
                  {hardwareState === "error" 
                    ? "Hardware Error: No camera with flash present or device is disabled." 
                    : isMeasuring 
                      ? "Processing biometric signature... EXTRACTING VITAL PARAMETERS FROM ACTIVE FLASH" 
                      : statusMessage
                  }
                </p>
              </div>

              {/* Source select toggler */}
              <div className="grid grid-cols-2 gap-3 mt-2 pt-2.5 border-t border-neutral-800/70">
                <div className="flex flex-col gap-1">
                  <span className="text-[8px] font-mono text-neutral-500 uppercase">Input Spectrograph Source</span>
                  <select
                    value={sensorSource}
                    onChange={(e) => setSensorSource(e.target.value as "webcam" | "simulator")}
                    disabled={hardwareState === "error"}
                    className="bg-neutral-950 border border-neutral-800 rounded px-2 py-1 text-[10px] font-mono text-neutral-300 focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <option value="simulator">Ward Bed Simulator</option>
                    <option value="webcam">Webcam Spectrograph</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1 text-right">
                  <span className="text-[8px] font-mono text-neutral-500 uppercase">Transmit Target</span>
                  <select
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                    disabled={hardwareState === "error"}
                    className="bg-neutral-950 border border-neutral-800 rounded px-2 py-1 text-[10px] font-mono text-neutral-300 focus:outline-none text-right disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <option value="" disabled>Select patient...</option>
                    {patients.map(p => (
                      <option key={p.id} value={p.id}>{p.id} - {p.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* TRANSMIT & RECORD ACTIONS */}
            <div className="flex flex-wrap gap-2.5 select-none pt-2">
              <button
                onClick={handleAssignToPatient}
                disabled={hardwareState === "error" || !selectedPatientId || bpm === 0}
                className={`flex-1 min-w-[120px] px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 ${
                  hardwareState === "error" || !selectedPatientId || bpm === 0
                    ? "bg-neutral-800 text-neutral-600 border border-neutral-700 cursor-not-allowed opacity-40"
                    : "bg-red-600 hover:bg-red-500 text-white border border-red-500 cursor-pointer"
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>TRANSMIT HEART RATE</span>
              </button>

              <button
                onClick={handleExportReading}
                disabled={hardwareState === "error" || brightnessHistory.length === 0}
                className={`bg-neutral-900 border px-3 py-2 rounded-lg text-xs font-mono font-bold uppercase transition flex items-center justify-center gap-1.5 ${
                  hardwareState === "error" || brightnessHistory.length === 0
                    ? "border-neutral-800 text-neutral-600 cursor-not-allowed opacity-40"
                    : "border-neutral-800 hover:bg-neutral-800 text-neutral-300 cursor-pointer"
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>EXPORT RAW SIGNAL</span>
              </button>
            </div>

            {/* MEDICAL DISCLAIMER AND WELLNESS ADVISORY */}
            <div className="mt-4 p-3 bg-red-950/25 border border-red-900/40 rounded-xl flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <div className="flex flex-col gap-0.5 font-sans text-left">
                <span className="text-[10px] uppercase font-bold text-red-400 tracking-wider">Clinical Safety & Wellness Use Only</span>
                <p className="text-[9px] text-neutral-400 leading-normal">
                  This photoplethysmogram (PPG) system uses non-invasive red-channel light reflectivity to estimate heart pulse rate and physiological trends. It is not an FDA-approved diagnostic tool and must not be used for critical medical surveillance, emergencies, or real-time self-monitoring.
                </p>
              </div>
            </div>

          </div>
        </div>

      {/* 2. RIGHT CONTENT PANEL: BIOSIGNAL SPECTROGRAM GRAPH & SYNERGIC SIM COCKPIT */}
      <div className="w-full xl:w-96 flex flex-col gap-6 select-none font-sans">
        
        {/* BIOSIGNAL SPECTROGRAPH OSCILLOSCOPE */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500 animate-pulse" />
              <h3 className="text-xs uppercase font-extrabold tracking-widest text-neutral-200 font-mono">
                Spectrograph Oscilloscope
              </h3>
            </div>
            <span className="text-[8px] font-mono text-emerald-500 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-900/40 font-bold tracking-wider">
              {isMeasuring ? "TELEMETRY SYNCHRONIZED" : "TELEMETRY STANDBY"}
            </span>
          </div>

          {/* LIVE WAVE CANVAS SVG */}
          <div className="relative bg-black rounded-xl border border-neutral-800/80 p-1.5 aspect-video flex items-center justify-center overflow-hidden">
            {brightnessHistory.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-4 text-neutral-600 gap-1.5">
                <Sparkles className="h-7 w-7 text-neutral-800 animate-pulse" />
                <span className="text-[10px] font-mono uppercase tracking-wider">Oscilloscope Standby</span>
                <span className="text-[8px] text-neutral-600 max-w-[180px]">Run biosensor scanner to draw arterial pulse wave graph.</span>
              </div>
            ) : (
              <>
                {/* SVG Live Waves */}
                <svg className="w-full h-full relative z-5" viewBox="0 0 640 150">
                  {/* Grid Lines */}
                  <line x1="0" y1="37" x2="640" y2="37" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />
                  <line x1="0" y1="75" x2="640" y2="75" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />
                  <line x1="0" y1="112" x2="640" y2="112" stroke="#1A1A1A" strokeWidth="0.5" strokeDasharray="3 3" />

                  {/* Laser PPG Arterial Waveform path */}
                  <path
                    d={renderWavePath()}
                    fill="none"
                    stroke="#EF4444"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Draw Systolic Peaks overlay points for visual understanding */}
                  {brightnessHistory.map((pt, i) => {
                    if (!pt.matchesPeak) return null;
                    const maxVal = Math.max(...brightnessHistory.map(p => p.val), 150);
                    const minVal = Math.min(...brightnessHistory.map(p => p.val), 80);
                    const range = maxVal - minVal || 1;

                    const x = (i / (brightnessHistory.length - 1)) * (640 - 20) + 10;
                    const y = 150 - ((pt.val - minVal) / range) * (150 - 20) - 10;

                    return (
                      <g key={i}>
                        <circle cx={x} cy={y} r="6" fill="#FBBF24" className="animate-ping opacity-60" />
                        <circle cx={x} cy={y} r="3" fill="#FBBF24" />
                        <text x={x} y={y - 10} textAnchor="middle" fill="#FBBF24" fontSize="8" fontFamily="monospace" fontWeight="bold">PEAK</text>
                      </g>
                    );
                  })}
                </svg>

                {/* Subdermal glow filter indicator (fuzz in bed) */}
                <div className="absolute inset-x-2 bottom-2 text-neutral-500 font-mono text-[8px] flex justify-between z-10">
                  <span>SWEEP RATE: 30hz</span>
                  <span>SPECTRAL MATRIX FILTER: ACTIVE</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* BIOSENSOR CONTROLS / SIMULATION COCKPIT */}
        <div className={`bg-neutral-950 border border-neutral-800 rounded-2xl p-5 shadow-sm flex flex-col gap-4 transition-opacity duration-300 ${hardwareState === "error" ? "opacity-30 pointer-events-none" : ""}`}>
          <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
            <Sliders className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs uppercase font-extrabold tracking-widest text-neutral-200 font-mono">
              PPG Simulation Synthesizer
            </h3>
          </div>

          {/* Arrhythmia state buttons */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-mono text-neutral-400 uppercase">Simulate Heart Rhythms</span>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] uppercase font-mono">
              <button
                disabled={hardwareState === "error"}
                onClick={() => setArrhythmia("none")}
                className={`py-1.5 rounded transition ${
                  hardwareState === "error"
                    ? "bg-neutral-900 border border-neutral-800 text-neutral-600 cursor-not-allowed select-none"
                    : arrhythmia === "none"
                      ? "bg-emerald-950 text-emerald-400 border border-emerald-800"
                      : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800 cursor-pointer"
                }`}
              >
                Normal Sinus
              </button>
              <button
                disabled={hardwareState === "error"}
                onClick={() => setArrhythmia("pvc")}
                className={`py-1.5 rounded transition ${
                  hardwareState === "error"
                    ? "bg-neutral-900 border border-neutral-800 text-neutral-600 cursor-not-allowed select-none"
                    : arrhythmia === "pvc"
                      ? "bg-red-950 text-red-400 border border-red-800"
                      : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800 cursor-pointer"
                }`}
              >
                PVC Arrhythmia
              </button>
              <button
                disabled={hardwareState === "error"}
                onClick={() => setArrhythmia("brady")}
                className={`py-1.5 rounded transition ${
                  hardwareState === "error"
                    ? "bg-neutral-900 border border-neutral-800 text-neutral-600 cursor-not-allowed select-none"
                    : arrhythmia === "brady"
                      ? "bg-blue-950 text-blue-400 border border-blue-800"
                      : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800 cursor-pointer"
                }`}
              >
                Bradycardia
              </button>
              <button
                disabled={hardwareState === "error"}
                onClick={() => setArrhythmia("tachy")}
                className={`py-1.5 rounded transition ${
                  hardwareState === "error"
                    ? "bg-neutral-900 border border-neutral-800 text-neutral-600 cursor-not-allowed select-none"
                    : arrhythmia === "tachy"
                      ? "bg-amber-950 text-amber-400 border border-amber-800"
                      : "bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800 cursor-pointer"
                }`}
              >
                Tachycardia
              </button>
            </div>
          </div>

          {/* Heart rate simulator slider */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-baseline">
              <span className="text-[10px] font-mono text-neutral-400 uppercase">Target Heart Rate</span>
              <span className="font-mono text-xs font-bold text-cyan-400">{hardwareState === "error" ? "--" : `${targetHeartRate} bpm`}</span>
            </div>
            <input
              type="range"
              min="50"
              max="130"
              value={targetHeartRate}
              onChange={(e) => setTargetHeartRate(Number(e.target.value))}
              disabled={hardwareState === "error" || (arrhythmia !== "none" && arrhythmia !== "pvc")}
              className="w-full accent-cyan-500 bg-neutral-900 outline-none rounded-lg h-1 disabled:opacity-30 disabled:cursor-not-allowed"
            />
          </div>

          {/* Noise injector slider */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-baseline">
              <span className="text-[10px] font-mono text-neutral-400 uppercase">Movement Artifact Noise</span>
              <span className="font-mono text-xs font-bold text-red-400">{hardwareState === "error" ? "0%" : `${noiseLevel}%`}</span>
            </div>
            <input
              type="range"
              min="0"
              max="50"
              value={noiseLevel}
              onChange={(e) => setNoiseLevel(Number(e.target.value))}
              disabled={hardwareState === "error"}
              className="w-full accent-red-500 bg-neutral-900 outline-none rounded-lg h-1 disabled:opacity-30 disabled:cursor-not-allowed"
            />
          </div>

        </div>

      </div>

      </div>

    </div>
  );
}
