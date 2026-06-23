import React, { useState } from "react";
import { 
  User, Calendar, Shield, Activity, Phone, Mail, Heart, 
  Ruler, Scale, EyeOff, Check, X, AlertTriangle, AlertCircle, 
  Plus, Trash2, Edit2, Sliders, Wind, Thermometer, Stethoscope, 
  Layers, Clock, FileText, CheckCircle
} from "lucide-react";

interface EditPatientProgressModalProps {
  patient: any;
  onClose: () => void;
  onSave: (updatedPatient: any) => void;
}

export function EditPatientProgressModal({ patient, onClose, onSave }: EditPatientProgressModalProps) {
  // Demographic state
  const [name, setName] = useState(patient.name || "");
  const [age, setAge] = useState<number>(patient.age || 0);
  const [dob, setDob] = useState(patient.dob || "");
  const [biologicalSex, setBiologicalSex] = useState(patient.biologicalSex || "Male");
  const [ward, setWard] = useState(patient.ward || "General");
  const [admissionReason, setAdmissionReason] = useState(patient.admissionReason || "");
  
  // Contact state
  const [phoneNumber, setPhoneNumber] = useState(patient.phoneNumber || "");
  const [emailAddress, setEmailAddress] = useState(patient.emailAddress || "");
  
  // Physical Baselines
  const [height, setHeight] = useState<string>(patient.height ? String(patient.height) : "");
  const [weight, setWeight] = useState<string>(patient.weight ? String(patient.weight) : "");
  
  // Kaggle disease profile
  const [disease, setDisease] = useState(patient.disease || "Pending Clinical Analysis");
  const [fever, setFever] = useState<"Yes" | "No">(patient.fever || "No");
  const [cough, setCough] = useState<"Yes" | "No">(patient.cough || "No");
  const [fatigue, setFatigue] = useState<"Yes" | "No">(patient.fatigue || "No");
  const [difficultyBreathing, setDifficultyBreathing] = useState<"Yes" | "No">(patient.difficultyBreathing || "No");
  const [cholesterolLevel, setCholesterolLevel] = useState<"Normal" | "High" | "Low">(patient.cholesterolLevel || "Normal");
  const [outcome, setOutcome] = useState<"Positive" | "Negative">(patient.outcome || "Positive");

  // Clinical Progress Tracking fields
  const [treatmentStage, setTreatmentStage] = useState<string>(patient.treatmentStage || "Active treatment");
  const [labNotes, setLabNotes] = useState<string>(patient.labNotes || "");
  const [treatmentResponse, setTreatmentResponse] = useState<string>(patient.treatmentResponse || "Stable (No change)");
  const [sessionDate, setSessionDate] = useState<string>(patient.sessionDate || new Date().toISOString().split('T')[0]);

  // Current Vitals state
  const [spo2, setSpo2] = useState<string>(String(patient.vitals.spo2));
  const [heartRate, setHeartRate] = useState<string>(String(patient.vitals.heartRate));
  const [systolic, setSystolic] = useState<string>(String(patient.vitals.systolic));
  const [diastolic, setDiastolic] = useState<string>(String(patient.vitals.diastolic));
  const [temperature, setTemperature] = useState<string>(String(patient.vitals.temperature));
  const [respiratoryRate, setRespiratoryRate] = useState<string>(String(patient.vitals.respiratoryRate));

  // Toggle for appending vital reading to historical arrays
  const [shouldLogToHistory, setShouldLogToHistory] = useState<boolean>(true);

  // Lists state
  const [allergies, setAllergies] = useState<string[]>(patient.allergies || []);
  const [allergyInput, setAllergyInput] = useState("");
  const [medications, setMedications] = useState<string[]>(patient.medications || []);
  const [medicationInput, setMedicationInput] = useState("");

  // Emergency contact
  const [emergencyName, setEmergencyName] = useState(patient.emergencyContact?.name || "");
  const [emergencyPhone, setEmergencyPhone] = useState(patient.emergencyContact?.phone || "");

  // Validation
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSavedSuccessfully, setIsSavedSuccessfully] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Vital ranges classification for live indicator warnings
  const getSpo2Class = (val: number) => {
    if (val < 90) return { label: "Critical Low", border: "border-red-500/40", text: "text-red-400 bg-red-950/45 border border-red-550/25 px-2 py-0.5" };
    if (val < 95) return { label: "Sub-optimal", border: "border-yellow-500/40", text: "text-yellow-400 bg-yellow-950/45 border border-yellow-550/25 px-2 py-0.5" };
    return { label: "Normal", border: "border-emerald-500/40", text: "text-emerald-400 bg-emerald-950/45 border border-emerald-550/25 px-2 py-0.5" };
  };

  const getHrClass = (val: number) => {
    if (val < 50 || val > 120) return { label: "Critical Rhythm", border: "border-red-500/40", text: "text-red-400 bg-red-950/45 border border-red-550/25 px-2 py-0.5" };
    if (val < 60 || val > 100) return { label: "Borderline", border: "border-yellow-500/40", text: "text-yellow-400 bg-yellow-950/45 border border-yellow-550/25 px-2 py-0.5" };
    return { label: "Eurythmic", border: "border-emerald-550/40", text: "text-emerald-400 bg-emerald-950/45 border border-emerald-550/25 px-2 py-0.5" };
  };

  const getBpClass = (sys: number, dia: number) => {
    if (sys > 160 || sys < 90 || dia > 100 || dia < 50) return { label: "Hypertensive/Hypotensive Crisis", border: "border-red-500/40", text: "text-red-400 bg-red-950/45 border border-red-550/25 px-2 py-0.5" };
    if (sys > 130 || sys < 95 || dia > 85 || dia < 60) return { label: "Borderline Blood Pressure", border: "border-yellow-500/40", text: "text-yellow-400 bg-yellow-950/45 border border-yellow-550/25 px-2 py-0.5" };
    return { label: "Normotensive", border: "border-emerald-550/40", text: "text-emerald-400 bg-emerald-950/45 border border-emerald-550/25 px-2 py-0.5" };
  };

  const handleAddAllergy = () => {
    const trimmed = allergyInput.trim();
    if (trimmed && !allergies.includes(trimmed)) {
      setAllergies([...allergies, trimmed]);
      setAllergyInput("");
    }
  };

  const handleRemoveAllergy = (index: number) => {
    setAllergies(allergies.filter((_, i) => i !== index));
  };

  const handleAddMedication = () => {
    const trimmed = medicationInput.trim();
    if (trimmed && !medications.includes(trimmed)) {
      setMedications([...medications, trimmed]);
      setMedicationInput("");
    }
  };

  const handleRemoveMedication = (index: number) => {
    setMedications(medications.filter((_, i) => i !== index));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tempErrors: Record<string, string> = {};

    // Basic sanitization & required fields checks
    if (!name.trim()) tempErrors.name = "Patient Name is required.";
    if (!dob) tempErrors.dob = "Date of Birth is required.";
    if (!admissionReason.trim()) tempErrors.admissionReason = "Admission reason is required.";

    const numericSpo2 = parseInt(spo2) || 0;
    const numericHR = parseInt(heartRate) || 0;
    const numericSys = parseInt(systolic) || 0;
    const numericDia = parseInt(diastolic) || 0;
    const numericTemp = parseFloat(temperature) || 0;
    const numericRR = parseInt(respiratoryRate) || 0;

    // Vitals Bounds Checks
    if (numericSpo2 < 50 || numericSpo2 > 100) tempErrors.spo2 = "SpO2 must be between 50% and 100%.";
    if (numericHR < 30 || numericHR > 250) tempErrors.heartRate = "Heart rate must reside between 30 and 250 bpm.";
    if (numericSys < 40 || numericSys > 280) tempErrors.systolic = "Systolic BP must range between 40 and 280 mmHg.";
    if (numericDia < 20 || numericDia > 180) tempErrors.diastolic = "Diastolic BP must range between 20 and 180 mmHg.";
    if (numericTemp < 30 || numericTemp > 45) tempErrors.temperature = "Temperature must reside between 30°C and 45°C.";
    if (numericRR < 4 || numericRR > 60) tempErrors.respiratoryRate = "Respiratory Rate must reside between 4 and 60 rpm.";

    if (Object.keys(tempErrors).length > 0) {
      setErrors(tempErrors);
      // scroll to validation element or alert
      return;
    }

    setErrors({});

    // Build the updated vitals object
    const updatedVitals = {
      spo2: numericSpo2,
      heartRate: numericHR,
      systolic: numericSys,
      diastolic: numericDia,
      temperature: numericTemp,
      respiratoryRate: numericRR
    };

    // Build the history with optional logging
    const updatedHistory = { ...patient.history };
    if (shouldLogToHistory) {
      // Append new readings and maintain sizing limit (caps at 30 items)
      updatedHistory.spo2 = [...(updatedHistory.spo2 || []), numericSpo2].slice(-30);
      updatedHistory.heartRate = [...(updatedHistory.heartRate || []), numericHR].slice(-30);
      updatedHistory.systolic = [...(updatedHistory.systolic || []), numericSys].slice(-30);
      updatedHistory.temperature = [...(updatedHistory.temperature || []), numericTemp].slice(-30);
      updatedHistory.respiratoryRate = [...(updatedHistory.respiratoryRate || []), numericRR].slice(-30);
    }

    // Dynamic risk assessment rating update based on new vitals
    let newTrend: "improving" | "stable" | "deteriorating" = patient.trend;
    if (numericSpo2 < 90 || numericHR > 120 || numericSys > 160) {
      newTrend = "deteriorating";
    } else if (numericSpo2 >= 95 && numericHR <= 90 && numericSys <= 125) {
      newTrend = "improving";
    }

    const updatedPatientRecord = {
      ...patient,
      name: name.trim(),
      age: parseInt(String(age)) || patient.age,
      dob,
      biologicalSex,
      ward,
      admissionReason: admissionReason.trim(),
      phoneNumber: phoneNumber || undefined,
      emailAddress: emailAddress || undefined,
      height: height ? parseFloat(height) : undefined,
      weight: weight ? parseFloat(weight) : undefined,
      disease,
      fever,
      cough,
      fatigue,
      difficultyBreathing,
      cholesterolLevel,
      outcome,
      // Progress inputs:
      treatmentStage,
      labNotes,
      treatmentResponse,
      sessionDate,
      vitals: updatedVitals,
      history: updatedHistory,
      trend: newTrend,
      allergies,
      medications,
      emergencyContact: {
        name: emergencyName || "Not supplied",
        phone: emergencyPhone || "Not supplied"
      }
    };

    setIsSaving(true);
    setErrors({});

    // Map frontend fields (camelCase) to backend expectations (snake_case)
    const backendPayload = {
      name: name.trim(),
      age: parseInt(String(age)) || patient.age,
      ward: ward,
      admission_reason: admissionReason.trim(),
      trend: newTrend,
      disease: disease,
      fever: fever,
      cough: cough,
      fatigue: fatigue,
      difficulty_breathing: difficultyBreathing,
      gender: biologicalSex === "Other" ? "Male" : biologicalSex,
      cholesterol_level: cholesterolLevel,
      outcome: outcome
    };

    fetch(`/api/patients/${patient.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(backendPayload)
    })
    .then(async (res) => {
      if (!res.ok) {
        const errMsg = await res.text();
        throw new Error(errMsg || "Failed to update patient details in database.");
      }
      return res.json();
    })
    .then((savedPatient) => {
      // Build final compatible record using database fields
      const finalRecord = {
        ...updatedPatientRecord,
        id: savedPatient.id,
        name: savedPatient.name,
        age: savedPatient.age,
        ward: savedPatient.ward,
        admissionReason: savedPatient.admission_reason || savedPatient.admissionReason,
        trend: savedPatient.trend,
        disease: savedPatient.disease,
        fever: savedPatient.fever,
        cough: savedPatient.cough,
        fatigue: savedPatient.fatigue,
        difficultyBreathing: savedPatient.difficulty_breathing || savedPatient.difficultyBreathing,
        gender: savedPatient.gender,
        cholesterolLevel: savedPatient.cholesterol_level || savedPatient.cholesterolLevel,
        outcome: savedPatient.outcome
      };
      onSave(finalRecord);
      setIsSavedSuccessfully(true);
      setTimeout(() => {
        onClose();
      }, 1200);
    })
    .catch((err) => {
      console.error("Database updating error:", err);
      setErrors(prev => ({ 
        ...prev, 
        formSubmit: err.message || "Network error updating patient in database." 
      }));
    })
    .finally(() => {
      setIsSaving(false);
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#030816]/80 backdrop-blur-md overflow-y-auto select-none">
      <div 
        className="w-full max-w-5xl glass-panel-heavy rounded-2xl overflow-hidden flex flex-col h-full max-h-[92vh] animate-fade-in"
        id="medical-progress-edit-modal"
      >
        {/* Modal Header */}
        <div className="bg-[#061427]/90 p-5 text-white flex items-center justify-between shrink-0 border-b border-[#00f0ff]/20">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#00f0ff]/10 rounded-xl border border-[#00f0ff]/25">
              <Edit2 className="h-5.5 w-5.5 text-[#00f0ff]" />
            </div>
            <div>
              <h1 className="text-md font-bold tracking-tight uppercase font-sans flex items-center gap-2 text-white">
                Clinical Progress & Edit Suite <span className="text-[10px] bg-[#00f0ff]/10 text-[#00f0ff] font-mono border border-[#00f0ff]/30 px-2 py-0.5 rounded-lg">{patient.id}</span>
              </h1>
              <p className="text-[10px] text-slate-400 font-mono leading-none mt-1 uppercase">
                Interactive Therapeutic Trajectory Editor // PHI Secure Client Storage
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/5 transition cursor-pointer text-slate-400 hover:text-[#00f0ff]"
            aria-label="Exit editing dashboard"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Dynamic Client Storage Safety Warning */}
        <div className="bg-[#ffcc00]/5 border-b border-[#ffcc00]/25 px-6 py-2.5 flex items-center gap-2 text-[#ffcc00] shrink-0 select-none">
          <Shield className="h-3.5 w-3.5 text-[#ffcc00] shrink-0 animate-pulse" />
          <span className="text-[10px] font-mono text-slate-300 tracking-wide uppercase">
            <strong>PHYSICIAN SAFETY NOTICE:</strong> Secure Client Workspace. Modifications sync with local in-memory states instantly. Avoid pasting sensitive PHI over unencrypted public channels.
          </span>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 bg-transparent">
          {isSavedSuccessfully ? (
            <div className="h-full flex flex-col items-center justify-center p-10 text-center animate-fade-in select-none">
              <div className="p-4 bg-emerald-500/15 rounded-full border border-emerald-500/35 text-emerald-400 mb-4 animate-bounce">
                <CheckCircle className="h-10 w-10 stroke-[2.5px]" />
              </div>
              <h2 className="text-xl font-bold text-[#00f0ff] font-sans uppercase tracking-wider glow-text-blue">
                Clinical Records Synchronized
              </h2>
              <p className="text-xs text-slate-300 max-w-sm mt-1.5 font-mono leading-relaxed">
                Therapeutic updates for {name} integrated successfully. Dashboard stats, risk trackers, and trend widgets updated across terminal.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-6 max-w-4xl mx-auto select-text" noValidate>
              
              {/* Validation Summary */}
              {Object.keys(errors).length > 0 && (
                <div className="bg-red-500/10 border border-red-500/35 rounded-xl p-4 flex gap-3 text-red-200 animate-fade-in select-none">
                  <AlertCircle className="h-5 w-5 shrink-0 text-red-400 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider glow-text-red">Sync Operations Disrupted ({Object.keys(errors).length})</p>
                    <p className="text-[10px] text-red-300 font-mono mt-0.5 leading-relaxed">
                      Please correct key variables: {Object.values(errors).join(" ")}
                    </p>
                  </div>
                </div>
              )}

              {/* CARD 1: MEDICAL PROGRESS TRACKING STATUS */}
              <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex items-center gap-1.5 border-b border-[#00f0ff]/15 pb-2 select-none">
                  <Layers className="h-4.5 w-4.5 text-[#00f0ff]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#00f0ff] font-mono glow-text-blue">
                    1. Thermal Clinical status & treatment trajectory
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Treatment Stage */}
                  <div className="flex flex-col gap-1.5 animate-fade-in">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Treatment Stage <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={treatmentStage}
                      onChange={(e) => setTreatmentStage(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    >
                      <option className="bg-[#061427] text-slate-100" value="Admitted">Admitted (Acute Admission)</option>
                      <option className="bg-[#061427] text-slate-100" value="Diagnostic phase">Diagnostic phase (Working Dx)</option>
                      <option className="bg-[#061427] text-slate-100" value="Active treatment">Active treatment / Therapeutic Protocol</option>
                      <option className="bg-[#061427] text-slate-100" value="Observation">Observation / Recovery Watch</option>
                      <option className="bg-[#061427] text-slate-100" value="Discharge planned">Discharge planned</option>
                      <option className="bg-[#061427] text-slate-100" value="Discharged">Discharged (Archived)</option>
                    </select>
                  </div>

                  {/* Treatment Response */}
                  <div className="flex flex-col gap-1.5 animate-fade-in">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Treatment Response Status
                    </label>
                    <select
                      value={treatmentResponse}
                      onChange={(e) => setTreatmentResponse(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    >
                      <option className="bg-[#061427] text-slate-100" value="Strong positive">Strong positive progress</option>
                      <option className="bg-[#061427] text-slate-100" value="Partial response">Partial / Gradual response</option>
                      <option className="bg-[#061427] text-slate-100" value="Stable (No change)">Stable (No apparent change)</option>
                      <option className="bg-[#061427] text-slate-100" value="Refractory/deteriorating">Refractory / Resisting therapeutic actions</option>
                      <option className="bg-[#061427] text-slate-100" value="Under clinical review">Under clinical review</option>
                    </select>
                  </div>

                  {/* Session / Last Review Date */}
                  <div className="flex flex-col gap-1.5 animate-fade-in">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Last Review Date
                    </label>
                    <input
                      type="date"
                      value={sessionDate}
                      onChange={(e) => setSessionDate(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    />
                  </div>
                </div>

                {/* Lab Notes & Treatment Notes */}
                <div className="flex flex-col gap-1.5 pt-2 animate-fade-in">
                  <label className="text-[11px] font-mono font-bold text-slate-300 uppercase flex items-center gap-1">
                    <FileText className="h-3 w-3 text-[#00f0ff]" /> Lab Notes, Diagnostic Reports & Medication Changes
                  </label>
                  <textarea
                    value={labNotes}
                    onChange={(e) => setLabNotes(e.target.value)}
                    placeholder="Enter longitudinal laboratory updates, electrolyte screens (K, Na, Mg), arterial blood gas indices, or titration schedules initialized today..."
                    rows={4}
                    className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none transition placeholder-slate-500"
                  />
                </div>
              </div>

              {/* CARD 2: REAL-TIME LONGITUDINAL VITALS OVERRIDES */}
              <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex items-center justify-between border-b border-[#00f0ff]/15 pb-2 select-none">
                  <div className="flex items-center gap-1.5">
                    <Activity className="h-4.5 w-4.5 text-[#00f0ff]" />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-[#00f0ff] font-mono glow-text-blue">
                      2. Real-Time Vitals Overrides & Telemetry Logs
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="shouldLogToHistory"
                      checked={shouldLogToHistory}
                      onChange={(e) => setShouldLogToHistory(e.target.checked)}
                      className="rounded bg-[#030816]/60 border border-[#00f0ff]/25 focus:ring-0 cursor-pointer h-3.5 w-3.5 text-[#00f0ff]"
                    />
                    <label htmlFor="shouldLogToHistory" className="text-[10px] font-mono font-bold text-slate-400 uppercase cursor-pointer hover:text-[#00f0ff] transition-colors">
                      Append to trends charts list
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                  {/* SpO2 */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        SPO₂ (%)
                      </label>
                      <span className={`text-[8.5px] rounded font-bold font-mono ${getSpo2Class(parseInt(spo2) || 0).text}`}>
                        {getSpo2Class(parseInt(spo2) || 0).label}
                      </span>
                    </div>
                    <input
                      type="number"
                      value={spo2}
                      onChange={(e) => setSpo2(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.spo2 ? "border-red-500 bg-red-950/20" : getSpo2Class(parseInt(spo2) || 0).border
                      }`}
                    />
                  </div>

                  {/* Heart Rate */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        Cardiac (BPM)
                      </label>
                      <span className={`text-[8.5px] rounded font-bold font-mono ${getHrClass(parseInt(heartRate) || 0).text}`}>
                        {getHrClass(parseInt(heartRate) || 0).label}
                      </span>
                    </div>
                    <input
                      type="number"
                      value={heartRate}
                      onChange={(e) => setHeartRate(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.heartRate ? "border-red-500 bg-red-950/20" : getHrClass(parseInt(heartRate) || 0).border
                      }`}
                    />
                  </div>

                  {/* Systolic BP */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        NIBP SYS
                      </label>
                      <span className="text-[8.5px] text-slate-400 font-mono font-bold">mmHg</span>
                    </div>
                    <input
                      type="number"
                      value={systolic}
                      onChange={(e) => setSystolic(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.systolic ? "border-red-500 bg-red-950/20" : "border-[#00f0ff]/20"
                      }`}
                    />
                  </div>

                  {/* Diastolic BP */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        NIBP DIA
                      </label>
                      <span className="text-[8.5px] text-slate-400 font-mono font-bold">mmHg</span>
                    </div>
                    <input
                      type="number"
                      value={diastolic}
                      onChange={(e) => setDiastolic(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.diastolic ? "border-red-500 bg-red-950/20" : "border-[#00f0ff]/20"
                      }`}
                    />
                  </div>

                  {/* Temperature */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        Temp (°C)
                      </label>
                      <span className="text-[8.5px] text-slate-400 font-mono font-bold">Celsius</span>
                    </div>
                    <input
                      type="number"
                      step="0.1"
                      value={temperature}
                      onChange={(e) => setTemperature(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.temperature ? "border-red-500 bg-red-950/20" : "border-[#00f0ff]/20"
                      }`}
                    />
                  </div>

                  {/* Respiratory Rate */}
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono font-bold text-slate-300 uppercase">
                        RESP (RPM)
                      </label>
                      <span className="text-[8.5px] text-slate-400 font-mono font-bold">Breaths</span>
                    </div>
                    <input
                      type="number"
                      value={respiratoryRate}
                      onChange={(e) => setRespiratoryRate(e.target.value)}
                      className={`bg-[#030816]/60 border rounded-xl px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none transition text-center focus:border-[#00f0ff] ${
                        errors.respiratoryRate ? "border-red-500 bg-red-950/20" : "border-[#00f0ff]/20"
                      }`}
                    />
                  </div>
                </div>
              </div>

              {/* CARD 3: DEMOGRAPHICS & CLINICAL RISK DISORDER PROFILE (KAGGLE ATTRIBUTES) */}
              <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex items-center gap-1.5 border-b border-[#00f0ff]/15 pb-2 select-none">
                  <User className="h-4.5 w-4.5 text-[#00f0ff]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#00f0ff] font-mono glow-text-blue">
                    3. Ward Demographic Profile & Clinical Identifiers
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  {/* Name */}
                  <div className="md:col-span-2 flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Patient Full Legal Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>

                  {/* Age */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Age <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="number"
                      value={age}
                      onChange={(e) => setAge(parseInt(e.target.value) || 0)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>

                  {/* DOB */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Date of Birth (DOB) <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-1">
                  {/* Biological Sex */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Biological Sex
                    </label>
                    <select
                      value={biologicalSex}
                      onChange={(e) => setBiologicalSex(e.target.value as any)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    >
                      <option className="bg-[#061427] text-slate-100" value="Male">Male (Clinical XY)</option>
                      <option className="bg-[#061427] text-slate-100" value="Female">Female (Clinical XX)</option>
                      <option className="bg-[#061427] text-slate-100" value="Other">Other / Indeterminate</option>
                    </select>
                  </div>

                  {/* Ward Assigned */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Assigned ICU Ward Room
                    </label>
                    <select
                      value={ward}
                      onChange={(e) => setWard(e.target.value as any)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition cursor-pointer"
                    >
                      <option className="bg-[#061427] text-slate-100" value="ICU-A">Ward ICU-A</option>
                      <option className="bg-[#061427] text-slate-100" value="ICU-B">Ward ICU-B</option>
                      <option className="bg-[#061427] text-slate-100" value="CCU">Ward CCU</option>
                      <option className="bg-[#061427] text-slate-100" value="General">General Care Block</option>
                    </select>
                  </div>

                  {/* Height */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Height (cm)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 175"
                      value={height}
                      onChange={(e) => setHeight(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition placeholder-slate-500"
                    />
                  </div>

                  {/* Weight */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 70"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition placeholder-slate-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {/* Phone */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      E.164 Patient Contact Phone Number
                    </label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>

                  {/* Email */}
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Secure Electronic Mail Address (Notification)
                    </label>
                    <input
                      type="email"
                      value={emailAddress}
                      onChange={(e) => setEmailAddress(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>
                </div>

                {/* Admission Reason */}
                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="text-[11px] font-mono font-bold text-slate-300 uppercase animate-fade-in">
                    Initial Admitting Diagnosis / Chief Complaint / Etiology <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={admissionReason}
                    onChange={(e) => setAdmissionReason(e.target.value)}
                    className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3.5 py-2 text-sm text-slate-100 focus:outline-none transition"
                  />
                </div>

                {/* Kaggle Disease profile parameters */}
                <div className="border border-[#00f0ff]/15 bg-[#00f0ff]/5 rounded-2xl p-4.5 mt-3 space-y-3">
                  <span className="text-[10px] font-bold font-mono tracking-wider uppercase text-slate-300 block border-b border-[#00f0ff]/15 pb-1 flex items-center gap-1 leading-none">
                    <Stethoscope className="h-3.5 w-3.5 text-[#00f0ff]" /> Kaggle Bio-Statistical Disease Indicators Map
                  </span>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold font-mono text-slate-400 uppercase">Clinical Diagnosis Target</label>
                      <input
                        type="text"
                        value={disease}
                        onChange={(e) => setDisease(e.target.value)}
                        className="bg-[#030816]/85 border border-[#00f0ff]/25 focus:border-[#00f0ff] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none transition"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold font-mono text-slate-400 uppercase">Cholesterol Risk Assessment</label>
                      <select
                        value={cholesterolLevel}
                        onChange={(e) => setCholesterolLevel(e.target.value as any)}
                        className="bg-[#030816]/85 border border-[#00f0ff]/25 focus:border-[#00f0ff] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none transition cursor-pointer text-slate-100"
                      >
                        <option className="bg-[#061427] text-slate-100" value="Normal">Normal baseline lipid profile</option>
                        <option className="bg-[#061427] text-slate-100" value="High">Hypercholesterolemia (Elevated)</option>
                        <option className="bg-[#061427] text-slate-100" value="Low">Low / Unusually reduced lipid indicator</option>
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold font-mono text-[#00f0ff] uppercase glow-text-blue">Therapeutic Outcome Target</label>
                      <select
                        value={outcome}
                        onChange={(e) => setOutcome(e.target.value as any)}
                        className="bg-[#030816]/85 border border-[#00f0ff]/25 focus:border-[#00f0ff] rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none transition cursor-pointer text-slate-100 font-semibold"
                      >
                        <option className="bg-[#061427] text-emerald-300" value="Positive">Positive (Responsive trajectory)</option>
                        <option className="bg-[#061427] text-rose-300" value="Negative">Negative (Resisting primary treatments)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-1 text-xs">
                    {/* Fever */}
                    <div className="flex items-center justify-between p-2 bg-[#030816]/40 border border-[#00f0ff]/15 rounded-lg">
                      <span className="font-semibold text-slate-300 font-sans">Fever (Pt Febrile)</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFever("Yes")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${fever === "Yes" ? "bg-red-500/20 text-red-300 border border-red-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          YES
                        </button>
                        <button
                          type="button"
                          onClick={() => setFever("No")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${fever === "No" ? "bg-emerald-500/20 text-[#22c55e] border border-emerald-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          NO
                        </button>
                      </div>
                    </div>

                    {/* Cough */}
                    <div className="flex items-center justify-between p-2 bg-[#030816]/40 border border-[#00f0ff]/15 rounded-lg">
                      <span className="font-semibold text-slate-300 font-sans">Persistent Cough</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCough("Yes")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${cough === "Yes" ? "bg-red-500/20 text-red-300 border border-red-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          YES
                        </button>
                        <button
                          type="button"
                          onClick={() => setCough("No")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${cough === "No" ? "bg-emerald-500/20 text-[#22c55e] border border-emerald-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          NO
                        </button>
                      </div>
                    </div>

                    {/* Fatigue */}
                    <div className="flex items-center justify-between p-2 bg-[#030816]/40 border border-[#00f0ff]/15 rounded-lg">
                      <span className="font-semibold text-slate-300 font-sans">Excess Fatigue</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFatigue("Yes")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${fatigue === "Yes" ? "bg-red-500/20 text-red-300 border border-red-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          YES
                        </button>
                        <button
                          type="button"
                          onClick={() => setFatigue("No")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${fatigue === "No" ? "bg-emerald-500/20 text-[#22c55e] border border-emerald-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          NO
                        </button>
                      </div>
                    </div>

                    {/* Difficulty Breathing */}
                    <div className="flex items-center justify-between p-2 bg-[#030816]/40 border border-[#00f0ff]/15 rounded-lg">
                      <span className="font-semibold text-slate-300 font-sans">Dyspnea (SOB)</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDifficultyBreathing("Yes")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${difficultyBreathing === "Yes" ? "bg-red-500/20 text-red-300 border border-red-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          YES
                        </button>
                        <button
                          type="button"
                          onClick={() => setDifficultyBreathing("No")}
                          className={`px-2 py-1 rounded text-[10px] font-mono font-bold transition-all cursor-pointer ${difficultyBreathing === "No" ? "bg-emerald-500/20 text-[#22c55e] border border-emerald-500/40 shadow-sm" : "bg-white/5 hover:bg-white/10 text-slate-400"}`}
                        >
                          NO
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 4: CLINICAL HISTORIC BACKGROUND (ALLERGIES / MEDS) */}
              <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex items-center gap-1.5 border-b border-[#00f0ff]/15 pb-2 select-none">
                  <Shield className="h-4.5 w-4.5 text-[#00f0ff]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#00f0ff] font-mono glow-text-blue">
                    4. Historic Clinical Baseline lists (Allergies & Meds)
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  {/* Allergies Block */}
                  <div className="space-y-3">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase block select-none">
                      Known Pharmacological / Environmental Allergies
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g. Penicillin, Peanuts"
                        value={allergyInput}
                        onChange={(e) => setAllergyInput(e.target.value)}
                        className="flex-1 bg-[#030816]/60 border border-[#00f0ff]/20 rounded-xl px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00f0ff]"
                      />
                      <button
                        type="button"
                        onClick={handleAddAllergy}
                        className="px-3.5 bg-[#00f0ff]/20 hover:bg-[#00f0ff]/30 text-[#00f0ff] border border-[#00f0ff]/30 text-xs font-bold font-mono uppercase tracking-wider rounded-xl cursor-pointer"
                      >
                        Add
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1.5 max-h-[120px] overflow-y-auto">
                      {allergies.length === 0 ? (
                        <span className="text-[11px] text-slate-400 font-mono">No active allergies reported (NKA)</span>
                      ) : (
                        allergies.map((al, idx) => (
                          <span key={al + idx} className="bg-rose-500/10 text-rose-300 border border-rose-500/20 rounded-lg py-1 px-2.5 font-bold flex items-center gap-1.5 font-mono">
                            {al}
                            <button
                              type="button"
                              onClick={() => handleRemoveAllergy(idx)}
                              className="text-rose-400 hover:text-rose-200 cursor-pointer text-[13px]"
                            >
                              &times;
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Medications Block */}
                  <div className="space-y-3">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase block select-none">
                      Active Home & Clinical Medications Ledger
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g. Lisinopril 10mg, Metformin 500mg"
                        value={medicationInput}
                        onChange={(e) => setMedicationInput(e.target.value)}
                        className="flex-1 bg-[#030816]/60 border border-[#00f0ff]/20 rounded-xl px-3 py-1.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00f0ff]"
                      />
                      <button
                        type="button"
                        onClick={handleAddMedication}
                        className="px-3.5 bg-[#00f0ff]/20 hover:bg-[#00f0ff]/30 text-[#00f0ff] border border-[#00f0ff]/30 text-xs font-bold font-mono uppercase tracking-wider rounded-xl cursor-pointer"
                      >
                        Add
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1.5 max-h-[120px] overflow-y-auto">
                      {medications.length === 0 ? (
                        <span className="text-[11px] text-slate-400 font-mono">None currently assigned</span>
                      ) : (
                        medications.map((md, idx) => (
                          <span key={md + idx} className="bg-[#00f0ff]/10 text-[#00f0ff] border border-[#00f0ff]/20 rounded-lg py-1 px-2.5 font-bold flex items-center gap-1.5 font-mono">
                            {md}
                            <button
                              type="button"
                              onClick={() => handleRemoveMedication(idx)}
                              className="text-[#00f0ff]/60 hover:text-[#00f0ff] cursor-pointer text-[13px]"
                            >
                              &times;
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* CARD 5: EMERGENCY CONTACTS */}
              <div className="glass-panel rounded-2xl p-5 space-y-4 shadow-lg">
                <div className="flex items-center gap-1.5 border-b border-[#00f0ff]/15 pb-2 select-none">
                  <Phone className="h-4.5 w-4.5 text-[#00f0ff]" />
                  <h2 className="text-xs font-bold uppercase tracking-wider text-[#00f0ff] font-mono glow-text-blue">
                    5. Family Medicine & Emergency Contacts
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Next of Kin / Contact full name
                    </label>
                    <input
                      type="text"
                      value={emergencyName}
                      onChange={(e) => setEmergencyName(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-[11px] font-mono font-bold text-slate-300 uppercase">
                      Contact Emergency phone number
                    </label>
                    <input
                      type="tel"
                      value={emergencyPhone}
                      onChange={(e) => setEmergencyPhone(e.target.value)}
                      className="bg-[#030816]/60 border border-[#00f0ff]/20 focus:border-[#00f0ff] rounded-xl px-3 py-2 text-sm text-slate-100 focus:outline-none transition"
                    />
                  </div>
                </div>
              </div>

              {/* Lower Controls */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#00f0ff]/15 select-none">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 border border-[#00f0ff]/25 hover:bg-[#00f0ff]/10 rounded-xl text-xs font-bold font-mono text-slate-400 hover:text-slate-200 uppercase tracking-widest transition cursor-pointer"
                >
                  Discard Edits
                </button>
                <button
                  type="submit"
                  className="bg-[#00f0ff]/20 hover:bg-[#00f0ff]/30 text-[#00f0ff] hover:text-white px-8 py-2.5 rounded-xl text-xs font-mono font-bold uppercase tracking-widest transition border border-[#00f0ff]/40 shadow-md cursor-pointer flex items-center gap-2 glow-border-blue"
                >
                  <Plus className="h-4 w-4" />
                  Save clinical record
                </button>
              </div>

            </form>
          )}
        </div>
      </div>
    </div>
  );
}
