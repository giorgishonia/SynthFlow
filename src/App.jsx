import { useState, useCallback, useRef, useEffect } from 'react';
import {
    NOTE_FREQUENCIES,
    getNoteFrequency,
    applyADSR,
    SYNTH_PRESETS,
    createKick,
    createSnare,
    createHiHat
} from './audio/nodeFactory';

// უნიკალური ID გენერატორი
let nodeIdCounter = 0;
const generateId = () => `node-${++nodeIdCounter}`;

// კლავიატურის ღილაკების ნოტებზე ასახვა
const KEY_MAP = {
    'a': 'C', 'w': 'C#', 's': 'D', 'e': 'D#', 'd': 'E', 'f': 'F',
    't': 'F#', 'g': 'G', 'y': 'G#', 'h': 'A', 'u': 'A#', 'j': 'B',
    'k': 'C+', 'o': 'C#+', 'l': 'D+', 'p': 'D#+'
};

// პიანინოს კლავიშების განლაგება
const WHITE_KEYS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const BLACK_KEYS = ['C#', 'D#', null, 'F#', 'G#', 'A#', null];

// ნაგულისხმევი ცარიელი პატერნი
const createEmptyPattern = () => ({
    kick: Array(16).fill(false),
    snare: Array(16).fill(false),
    hihat: Array(16).fill(false),
    openhat: Array(16).fill(false)
});

// SVG ხატულები
const Icons = {
    play: <svg viewBox="0 0 24 24"><polygon points="5,3 19,12 5,21" fill="currentColor" /></svg>,
    stop: <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" fill="currentColor" /></svg>,
    power: <svg viewBox="0 0 24 24"><path d="M18.36 6.64a9 9 0 1 1-12.73 0" /><line x1="12" y1="2" x2="12" y2="12" /></svg>,
    record: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="currentColor" /></svg>,
    save: <svg viewBox="0 0 24 24"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></svg>,
    load: <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" /></svg>,
    clear: <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>,
    folder: <svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" /></svg>
};

// ოსცილოსკოპის კომპონენტი
function Oscilloscope({ analyser }) {
    const canvasRef = useRef(null);
    const animationRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            canvas.width = rect.width * dpr;
            canvas.height = rect.height * dpr;
            ctx.scale(dpr, dpr);
        };
        resize();
        window.addEventListener('resize', resize);

        const draw = () => {
            const rect = canvas.getBoundingClientRect();
            const width = rect.width;
            const height = rect.height;

            ctx.fillStyle = 'rgba(10, 10, 15, 0.3)';
            ctx.fillRect(0, 0, width, height);

            ctx.strokeStyle = 'rgba(42, 42, 58, 0.5)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, height / 2);
            ctx.lineTo(width, height / 2);
            ctx.stroke();

            if (analyser) {
                const bufferLength = analyser.frequencyBinCount;
                const dataArray = new Uint8Array(bufferLength);
                analyser.getByteTimeDomainData(dataArray);

                ctx.lineWidth = 2;
                ctx.strokeStyle = '#00fff0';
                ctx.shadowColor = '#00fff0';
                ctx.shadowBlur = 10;
                ctx.beginPath();

                const sliceWidth = width / bufferLength;
                let x = 0;

                for (let i = 0; i < bufferLength; i++) {
                    const v = dataArray[i] / 128.0;
                    const y = (v * height) / 2;

                    if (i === 0) {
                        ctx.moveTo(x, y);
                    } else {
                        ctx.lineTo(x, y);
                    }
                    x += sliceWidth;
                }

                ctx.lineTo(width, height / 2);
                ctx.stroke();
                ctx.shadowBlur = 0;
            }

            animationRef.current = requestAnimationFrame(draw);
        };

        draw();

        return () => {
            window.removeEventListener('resize', resize);
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [analyser]);

    return <canvas ref={canvasRef} className="oscilloscope-canvas" />;
}

// პიანინოს კლავიატურის კომპონენტი
function PianoKeyboard({ octave, onNoteOn, onNoteOff, activeNotes }) {
    const handleMouseDown = (note, oct) => {
        const fullNote = `${note}${oct}`;
        onNoteOn(fullNote);
    };

    const handleMouseUp = (note, oct) => {
        const fullNote = `${note}${oct}`;
        onNoteOff(fullNote);
    };

    const renderOctave = (oct) => (
        <div className="piano-octave" key={oct}>
            <div className="white-keys">
                {WHITE_KEYS.map((note) => {
                    const fullNote = `${note}${oct}`;
                    const isActive = activeNotes.has(fullNote);
                    return (
                        <div
                            key={note}
                            className={`piano-key white ${isActive ? 'active' : ''}`}
                            onMouseDown={() => handleMouseDown(note, oct)}
                            onMouseUp={() => handleMouseUp(note, oct)}
                            onMouseLeave={() => handleMouseUp(note, oct)}
                        >
                            <span className="key-label">{note}</span>
                        </div>
                    );
                })}
            </div>
            <div className="black-keys">
                {BLACK_KEYS.map((note, i) => {
                    if (!note) return <div key={i} className="black-key-spacer" />;
                    const fullNote = `${note}${oct}`;
                    const isActive = activeNotes.has(fullNote);
                    return (
                        <div
                            key={note}
                            className={`piano-key black ${isActive ? 'active' : ''}`}
                            onMouseDown={() => handleMouseDown(note, oct)}
                            onMouseUp={() => handleMouseUp(note, oct)}
                            onMouseLeave={() => handleMouseUp(note, oct)}
                        />
                    );
                })}
            </div>
        </div>
    );

    return (
        <div className="piano-keyboard">
            {renderOctave(octave)}
            {renderOctave(octave + 1)}
        </div>
    );
}

// დრამ პადის კომპონენტი
function DrumPad({ audioCtx, masterGain }) {
    const [activePads, setActivePads] = useState(new Set());

    const playDrum = (type) => {
        if (!audioCtx || !masterGain) return;

        setActivePads(prev => new Set([...prev, type]));
        setTimeout(() => setActivePads(prev => {
            const next = new Set(prev);
            next.delete(type);
            return next;
        }), 100);

        let drumNode;
        switch (type) {
            case 'kick':
                drumNode = createKick(audioCtx, audioCtx.currentTime);
                break;
            case 'snare':
                drumNode = createSnare(audioCtx, audioCtx.currentTime);
                break;
            case 'hihat':
                drumNode = createHiHat(audioCtx, audioCtx.currentTime, false);
                break;
            case 'openhat':
                drumNode = createHiHat(audioCtx, audioCtx.currentTime, true);
                break;
        }

        if (drumNode) {
            drumNode.connect(masterGain);
        }
    };

    return (
        <div className="drum-pads">
            <div className="drum-section-title">DRUMS</div>
            <div className="drum-grid">
                {['kick', 'snare', 'hihat', 'openhat'].map(type => (
                    <button
                        key={type}
                        className={`drum-pad ${type} ${activePads.has(type) ? 'active' : ''}`}
                        onClick={() => playDrum(type)}
                    >
                        {type === 'openhat' ? 'OPEN HH' : type.toUpperCase()}
                    </button>
                ))}
            </div>
        </div>
    );
}

// სტეპ სეკვენსერის კომპონენტი - იღებს ნაბიჯებს მშობლისგან
function StepSequencer({ steps, setSteps, currentStep, onSave, onLoad, onClear, savedPatterns }) {
    const [showSaveModal, setShowSaveModal] = useState(false);
    const [showLoadModal, setShowLoadModal] = useState(false);
    const [patternName, setPatternName] = useState('');

    const toggleStep = (track, step) => {
        setSteps(prev => ({
            ...prev,
            [track]: prev[track].map((v, i) => i === step ? !v : v)
        }));
    };

    const handleSave = () => {
        if (patternName.trim()) {
            onSave(patternName.trim());
            setPatternName('');
            setShowSaveModal(false);
        }
    };

    const handleLoad = (name) => {
        onLoad(name);
        setShowLoadModal(false);
    };

    return (
        <div className="step-sequencer">
            <div className="seq-header">
                <span className="seq-title">STEP SEQUENCER</span>
                <div className="seq-actions">
                    <button className="seq-action-btn" onClick={() => setShowSaveModal(true)} title="Save Pattern">
                        {Icons.save}
                    </button>
                    <button className="seq-action-btn" onClick={() => setShowLoadModal(true)} title="Load Pattern">
                        {Icons.folder}
                    </button>
                    <button className="seq-action-btn" onClick={onClear} title="Clear Pattern">
                        {Icons.clear}
                    </button>
                </div>
                <span className="seq-step-label">Step: {currentStep + 1} / 16</span>
            </div>

            {['kick', 'snare', 'hihat', 'openhat'].map(track => (
                <div className="seq-row" key={track}>
                    <div className="seq-track-label">{track === 'openhat' ? 'O-HAT' : track.toUpperCase()}</div>
                    <div className="seq-steps">
                        {steps[track].map((active, i) => (
                            <button
                                key={i}
                                className={`seq-step ${active ? 'active' : ''} ${currentStep === i ? 'current' : ''} ${i % 4 === 0 ? 'beat' : ''}`}
                                onClick={() => toggleStep(track, i)}
                            />
                        ))}
                    </div>
                </div>
            ))}

            {/* შენახვის მოდალი */}
            {showSaveModal && (
                <div className="modal-overlay" onClick={() => setShowSaveModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-title">SAVE PATTERN</div>
                        <input
                            type="text"
                            className="modal-input"
                            placeholder="Pattern name..."
                            value={patternName}
                            onChange={e => setPatternName(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleSave()}
                            autoFocus
                        />
                        <div className="modal-actions">
                            <button className="modal-btn cancel" onClick={() => setShowSaveModal(false)}>Cancel</button>
                            <button className="modal-btn save" onClick={handleSave}>Save</button>
                        </div>
                    </div>
                </div>
            )}

            {/* ჩატვირთვის მოდალი */}
            {showLoadModal && (
                <div className="modal-overlay" onClick={() => setShowLoadModal(false)}>
                    <div className="modal" onClick={e => e.stopPropagation()}>
                        <div className="modal-title">LOAD PATTERN</div>
                        <div className="pattern-list">
                            {savedPatterns.length === 0 ? (
                                <div className="no-patterns">No saved patterns yet</div>
                            ) : (
                                savedPatterns.map(({ name, pattern }) => (
                                    <button key={name} className="pattern-item" onClick={() => handleLoad(name)}>
                                        {name}
                                    </button>
                                ))
                            )}
                        </div>
                        <div className="modal-actions">
                            <button className="modal-btn cancel" onClick={() => setShowLoadModal(false)}>Close</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// პრესეტების ამრჩევი კომპონენტი
function PresetSelector({ currentPreset, onSelect }) {
    return (
        <div className="preset-selector">
            <div className="preset-title">PRESETS</div>
            <div className="preset-grid">
                {Object.entries(SYNTH_PRESETS).map(([key, preset]) => (
                    <button
                        key={key}
                        className={`preset-btn ${currentPreset === key ? 'active' : ''}`}
                        onClick={() => onSelect(key)}
                    >
                        {preset.name}
                    </button>
                ))}
            </div>
        </div>
    );
}

// ADSR ჩვენების კომპონენტი
function ADSRDisplay({ attack, decay, sustain, release, onChange }) {
    return (
        <div className="adsr-panel">
            <div className="adsr-title">ENVELOPE</div>
            <div className="adsr-controls">
                <div className="adsr-knob">
                    <input
                        type="range" min="0.001" max="2" step="0.01"
                        value={attack}
                        onChange={(e) => onChange({ attack: parseFloat(e.target.value) })}
                        className="adsr-slider"
                    />
                    <span className="adsr-label">ATK</span>
                    <span className="adsr-value">{attack.toFixed(2)}s</span>
                </div>
                <div className="adsr-knob">
                    <input
                        type="range" min="0.001" max="2" step="0.01"
                        value={decay}
                        onChange={(e) => onChange({ decay: parseFloat(e.target.value) })}
                        className="adsr-slider"
                    />
                    <span className="adsr-label">DEC</span>
                    <span className="adsr-value">{decay.toFixed(2)}s</span>
                </div>
                <div className="adsr-knob">
                    <input
                        type="range" min="0" max="1" step="0.01"
                        value={sustain}
                        onChange={(e) => onChange({ sustain: parseFloat(e.target.value) })}
                        className="adsr-slider"
                    />
                    <span className="adsr-label">SUS</span>
                    <span className="adsr-value">{(sustain * 100).toFixed(0)}%</span>
                </div>
                <div className="adsr-knob">
                    <input
                        type="range" min="0.01" max="3" step="0.01"
                        value={release}
                        onChange={(e) => onChange({ release: parseFloat(e.target.value) })}
                        className="adsr-slider"
                    />
                    <span className="adsr-label">REL</span>
                    <span className="adsr-value">{release.toFixed(2)}s</span>
                </div>
            </div>
        </div>
    );
}

// ფილტრის კონტროლის კომპონენტი
function FilterControl({ frequency, q, onChange }) {
    return (
        <div className="filter-panel">
            <div className="filter-title">FILTER</div>
            <div className="filter-controls">
                <div className="filter-knob">
                    <input
                        type="range" min="20" max="20000" step="1"
                        value={frequency}
                        onChange={(e) => onChange({ filterFreq: parseFloat(e.target.value) })}
                        className="filter-slider"
                    />
                    <span className="filter-label">CUTOFF</span>
                    <span className="filter-value">{frequency >= 1000 ? `${(frequency / 1000).toFixed(1)}k` : frequency} Hz</span>
                </div>
                <div className="filter-knob">
                    <input
                        type="range" min="0.1" max="20" step="0.1"
                        value={q}
                        onChange={(e) => onChange({ filterQ: parseFloat(e.target.value) })}
                        className="filter-slider"
                    />
                    <span className="filter-label">RESO</span>
                    <span className="filter-value">{q.toFixed(1)}</span>
                </div>
            </div>
        </div>
    );
}

// ეფექტების პანელის კომპონენტი
function EffectsPanel({ delay, reverb, distortion, onChange }) {
    return (
        <div className="effects-panel">
            <div className="effect-title">EFFECTS</div>
            <div className="effect-row">
                <span className="effect-label">DELAY</span>
                <input type="range" min="0" max="1" step="0.01" value={delay}
                    onChange={(e) => onChange({ delay: parseFloat(e.target.value) })}
                    className="effect-slider"
                />
                <span className="effect-value">{(delay * 100).toFixed(0)}%</span>
            </div>
            <div className="effect-row">
                <span className="effect-label">REVERB</span>
                <input type="range" min="0" max="1" step="0.01" value={reverb}
                    onChange={(e) => onChange({ reverb: parseFloat(e.target.value) })}
                    className="effect-slider"
                />
                <span className="effect-value">{(reverb * 100).toFixed(0)}%</span>
            </div>
            <div className="effect-row">
                <span className="effect-label">DRIVE</span>
                <input type="range" min="0" max="100" step="1" value={distortion}
                    onChange={(e) => onChange({ distortion: parseFloat(e.target.value) })}
                    className="effect-slider"
                />
                <span className="effect-value">{distortion.toFixed(0)}</span>
            </div>
        </div>
    );
}

// მთავარი აპლიკაცია
function App() {
    // აუდიო კონტექსტი და ნოდები
    const audioCtxRef = useRef(null);
    const analyserRef = useRef(null);
    const masterGainRef = useRef(null);
    const filterRef = useRef(null);
    const delayRef = useRef(null);
    const reverbRef = useRef(null);
    const distortionRef = useRef(null);

    // აქტიური ნოტების თვალყურის დევნება
    const activeVoicesRef = useRef(new Map());

    // სეკვენსერის რეფერენსები
    const stepRef = useRef(-1);
    const intervalRef = useRef(null);

    // მდგომარეობა
    const [isRunning, setIsRunning] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [activeNotes, setActiveNotes] = useState(new Set());
    const [octave, setOctave] = useState(4);
    const [currentPreset, setCurrentPreset] = useState('lead');
    const [bpm, setBpm] = useState(140); // Trap-ის ნაგულისხმევი BPM
    const [masterVolume, setMasterVolume] = useState(0.7);
    const [currentStep, setCurrentStep] = useState(-1);

    // პატერნის მდგომარეობა (ამოღებულია StepSequencer-იდან)
    const [steps, setSteps] = useState(createEmptyPattern());

    // შენახული პატერნები (შენახულია localStorage-ში)
    const [savedPatterns, setSavedPatterns] = useState(() => {
        try {
            const saved = localStorage.getItem('synthflow-patterns');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    // სინთეზატორის პარამეტრები
    const [synthParams, setSynthParams] = useState({
        waveform: 'sawtooth',
        attack: 0.01,
        decay: 0.1,
        sustain: 0.8,
        release: 0.2,
        filterFreq: 2000,
        filterQ: 2,
        delay: 0.2,
        reverb: 0.15,
        distortion: 0
    });

    // ჩაწერის მდგომარეობა
    const mediaRecorderRef = useRef(null);
    const recordedChunksRef = useRef([]);

    // პატერნების შენახვა localStorage-ში
    useEffect(() => {
        localStorage.setItem('synthflow-patterns', JSON.stringify(savedPatterns));
    }, [savedPatterns]);

    // Save pattern
    const savePattern = useCallback((name) => {
        const newPattern = { name, pattern: { ...steps }, bpm, synthParams };
        setSavedPatterns(prev => {
            const filtered = prev.filter(p => p.name !== name);
            return [...filtered, newPattern];
        });
    }, [steps, bpm, synthParams]);

    // პატერნის ჩატვირთვა
    const loadPattern = useCallback((name) => {
        const found = savedPatterns.find(p => p.name === name);
        if (found) {
            setSteps(found.pattern);
            if (found.bpm) setBpm(found.bpm);
            if (found.synthParams) setSynthParams(found.synthParams);
        }
    }, [savedPatterns]);

    // პატერნის გასუფთავება
    const clearPattern = useCallback(() => {
        setSteps(createEmptyPattern());
    }, []);

    // აუდიო კონტექსტის ინიციალიზაცია
    const initAudio = useCallback(() => {
        if (!audioCtxRef.current) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            audioCtxRef.current = new AudioContext();

            masterGainRef.current = audioCtxRef.current.createGain();
            masterGainRef.current.gain.value = masterVolume;

            filterRef.current = audioCtxRef.current.createBiquadFilter();
            filterRef.current.type = 'lowpass';
            filterRef.current.frequency.value = synthParams.filterFreq;
            filterRef.current.Q.value = synthParams.filterQ;

            delayRef.current = audioCtxRef.current.createDelay(5.0);
            delayRef.current.delayTime.value = 0.3;
            const delayFeedback = audioCtxRef.current.createGain();
            delayFeedback.gain.value = 0.4;
            const delayWet = audioCtxRef.current.createGain();
            delayWet.gain.value = synthParams.delay;
            delayRef.current.connect(delayFeedback);
            delayFeedback.connect(delayRef.current);
            delayRef.current.connect(delayWet);

            const convolver = audioCtxRef.current.createConvolver();
            const reverbWet = audioCtxRef.current.createGain();
            reverbWet.gain.value = synthParams.reverb;

            const duration = 2;
            const sampleRate = audioCtxRef.current.sampleRate;
            const length = sampleRate * duration;
            const impulse = audioCtxRef.current.createBuffer(2, length, sampleRate);
            for (let channel = 0; channel < 2; channel++) {
                const channelData = impulse.getChannelData(channel);
                for (let i = 0; i < length; i++) {
                    channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, duration);
                }
            }
            convolver.buffer = impulse;
            convolver.connect(reverbWet);
            reverbRef.current = { convolver, wet: reverbWet };

            distortionRef.current = audioCtxRef.current.createWaveShaper();
            updateDistortion(synthParams.distortion);

            analyserRef.current = audioCtxRef.current.createAnalyser();
            analyserRef.current.fftSize = 2048;

            filterRef.current.connect(distortionRef.current);
            distortionRef.current.connect(analyserRef.current);
            distortionRef.current.connect(delayRef.current);
            distortionRef.current.connect(convolver);
            delayWet.connect(analyserRef.current);
            reverbWet.connect(analyserRef.current);
            analyserRef.current.connect(masterGainRef.current);
            masterGainRef.current.connect(audioCtxRef.current.destination);
        }

        if (audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume();
        }

        setIsRunning(true);
        return audioCtxRef.current;
    }, [masterVolume, synthParams]);

    // სეკვენსერის დაკვრა
    useEffect(() => {
        if (isPlaying && audioCtxRef.current && filterRef.current) {
            const stepDuration = (60 / bpm) / 4 * 1000;

            intervalRef.current = setInterval(() => {
                stepRef.current = (stepRef.current + 1) % 16;
                setCurrentStep(stepRef.current);

                const step = stepRef.current;
                const time = audioCtxRef.current.currentTime;

                if (steps.kick[step]) {
                    createKick(audioCtxRef.current, time).connect(filterRef.current);
                }
                if (steps.snare[step]) {
                    createSnare(audioCtxRef.current, time).connect(filterRef.current);
                }
                if (steps.hihat[step]) {
                    createHiHat(audioCtxRef.current, time, false).connect(filterRef.current);
                }
                if (steps.openhat[step]) {
                    createHiHat(audioCtxRef.current, time, true).connect(filterRef.current);
                }
            }, stepDuration);
        } else {
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
                intervalRef.current = null;
            }
            stepRef.current = -1;
            setCurrentStep(-1);
        }

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, [isPlaying, bpm, steps]);

    // დისტორშენის მრუდის განახლება
    const updateDistortion = (amount) => {
        if (!distortionRef.current) return;
        const samples = 44100;
        const curve = new Float32Array(samples);
        const deg = Math.PI / 180;
        for (let i = 0; i < samples; i++) {
            const x = (i * 2) / samples - 1;
            curve[i] = amount === 0 ? x : ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
        }
        distortionRef.current.curve = curve;
    };

    // ნოტის დაკვრა
    const playNote = useCallback((noteName) => {
        if (!audioCtxRef.current) initAudio();
        const ctx = audioCtxRef.current;
        if (!ctx || activeVoicesRef.current.has(noteName)) return;

        const note = noteName.replace(/[\d+]/g, '');
        const oct = noteName.includes('+') ? octave + 1 :
            parseInt(noteName.match(/\d/)?.[0]) || octave;
        const freq = getNoteFrequency(note, oct);

        const osc = ctx.createOscillator();
        osc.type = synthParams.waveform;
        osc.frequency.value = freq;

        const gain = ctx.createGain();
        gain.gain.value = 0;

        const envelope = applyADSR(ctx, gain, {
            attack: synthParams.attack,
            decay: synthParams.decay,
            sustain: synthParams.sustain,
            release: synthParams.release,
            maxGain: 0.3
        });

        osc.connect(gain);
        gain.connect(filterRef.current);
        osc.start();

        activeVoicesRef.current.set(noteName, { osc, gain, envelope });
        setActiveNotes(prev => new Set([...prev, noteName]));
    }, [initAudio, octave, synthParams]);

    // ნოტის გაჩერება
    const stopNote = useCallback((noteName) => {
        const voice = activeVoicesRef.current.get(noteName);
        if (voice) {
            const releaseTime = voice.envelope.triggerRelease();
            setTimeout(() => {
                try {
                    voice.osc.stop();
                    voice.osc.disconnect();
                    voice.gain.disconnect();
                } catch (e) { }
                activeVoicesRef.current.delete(noteName);
            }, releaseTime * 1000 + 50);

            setActiveNotes(prev => {
                const next = new Set(prev);
                next.delete(noteName);
                return next;
            });
        }
    }, []);

    // კლავიატურის შეყვანის დამუშავება
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.repeat || e.target.tagName === 'INPUT') return;
            const note = KEY_MAP[e.key.toLowerCase()];
            if (note) playNote(note);
            if (e.key === 'z') setOctave(o => Math.max(1, o - 1));
            if (e.key === 'x') setOctave(o => Math.min(7, o + 1));
            if (e.key === ' ') {
                e.preventDefault();
                if (!isRunning) initAudio();
                setIsPlaying(p => !p);
            }
        };

        const handleKeyUp = (e) => {
            const note = KEY_MAP[e.key.toLowerCase()];
            if (note) stopNote(note);
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [playNote, stopNote, isRunning, initAudio]);

    // პრესეტის გამოყენება
    const applyPreset = useCallback((presetKey) => {
        const preset = SYNTH_PRESETS[presetKey];
        if (preset) {
            setCurrentPreset(presetKey);
            setSynthParams(prev => ({
                ...prev,
                waveform: preset.waveform,
                attack: preset.attack,
                decay: preset.decay,
                sustain: preset.sustain,
                release: preset.release,
                filterFreq: preset.filterFreq,
                filterQ: preset.filterQ
            }));
        }
    }, []);

    // სინთეზატორის პარამეტრების განახლება
    const updateSynthParams = useCallback((changes) => {
        setSynthParams(prev => ({ ...prev, ...changes }));

        if (changes.filterFreq !== undefined && filterRef.current) {
            filterRef.current.frequency.value = changes.filterFreq;
        }
        if (changes.filterQ !== undefined && filterRef.current) {
            filterRef.current.Q.value = changes.filterQ;
        }
        if (changes.distortion !== undefined) {
            updateDistortion(changes.distortion);
        }
    }, []);

    // მთავარი ხმის განახლება
    useEffect(() => {
        if (masterGainRef.current) {
            masterGainRef.current.gain.value = masterVolume;
        }
    }, [masterVolume]);

    // ჩართვა/გამორთვა
    const togglePower = () => {
        if (!isRunning) {
            initAudio();
        } else if (audioCtxRef.current) {
            if (audioCtxRef.current.state === 'running') {
                audioCtxRef.current.suspend();
                setIsRunning(false);
            } else {
                audioCtxRef.current.resume();
                setIsRunning(true);
            }
        }
    };

    // ჩაწერის დაწყება/შეწყვეტა
    const toggleRecording = async () => {
        if (!isRecording) {
            if (!audioCtxRef.current) initAudio();

            const dest = audioCtxRef.current.createMediaStreamDestination();
            masterGainRef.current.connect(dest);

            const mediaRecorder = new MediaRecorder(dest.stream);
            recordedChunksRef.current = [];

            mediaRecorder.ondataavailable = (e) => {
                if (e.data.size > 0) {
                    recordedChunksRef.current.push(e.data);
                }
            };

            mediaRecorder.onstop = () => {
                const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `synthflow-recording-${Date.now()}.webm`;
                a.click();
                URL.revokeObjectURL(url);
            };

            mediaRecorderRef.current = mediaRecorder;
            mediaRecorder.start();
            setIsRecording(true);
        } else {
            if (mediaRecorderRef.current) {
                mediaRecorderRef.current.stop();
                setIsRecording(false);
            }
        }
    };

    return (
        <div className="app-container">
            {/* Header */}
            <header className="app-header">
                <div className="logo">
                    <span className="logo-text">SYNTH</span>
                    <span className="logo-accent">FLOW</span>
                    <span className="logo-pro">PRO</span>
                </div>

                <div className="transport-controls">
                    <button
                        className={`transport-btn ${isPlaying ? 'active' : ''}`}
                        onClick={() => {
                            if (!isRunning) initAudio();
                            setIsPlaying(!isPlaying);
                        }}
                        title="Play/Stop (Spacebar)"
                    >
                        {isPlaying ? Icons.stop : Icons.play}
                    </button>
                    <button
                        className={`transport-btn record ${isRecording ? 'active' : ''}`}
                        onClick={toggleRecording}
                        title="Record"
                    >
                        {Icons.record}
                    </button>
                    <div className="bpm-control">
                        <span className="bpm-label">BPM</span>
                        <input
                            type="number"
                            min="60"
                            max="200"
                            value={bpm}
                            onChange={(e) => setBpm(parseInt(e.target.value) || 120)}
                            className="bpm-input"
                        />
                    </div>
                </div>

                <div className="master-controls">
                    <div className="master-volume">
                        <span className="vol-label">MASTER</span>
                        <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={masterVolume}
                            onChange={(e) => setMasterVolume(parseFloat(e.target.value))}
                            className="master-slider"
                        />
                        <span className="vol-value">{(masterVolume * 100).toFixed(0)}%</span>
                    </div>
                    <button
                        className={`power-btn ${isRunning ? 'active' : ''}`}
                        onClick={togglePower}
                    >
                        {Icons.power}
                    </button>
                </div>
            </header>

            {/* Main Content */}
            <main className="main-content">
                {/* Left Panel - Synth Controls */}
                <aside className="left-panel">
                    <PresetSelector currentPreset={currentPreset} onSelect={applyPreset} />

                    <div className="waveform-selector">
                        <div className="wave-title">WAVEFORM</div>
                        <div className="wave-buttons">
                            {['sine', 'triangle', 'square', 'sawtooth'].map(wave => (
                                <button
                                    key={wave}
                                    className={`wave-btn ${synthParams.waveform === wave ? 'active' : ''}`}
                                    onClick={() => updateSynthParams({ waveform: wave })}
                                >
                                    {wave.slice(0, 3).toUpperCase()}
                                </button>
                            ))}
                        </div>
                    </div>

                    <ADSRDisplay
                        attack={synthParams.attack}
                        decay={synthParams.decay}
                        sustain={synthParams.sustain}
                        release={synthParams.release}
                        onChange={updateSynthParams}
                    />

                    <FilterControl
                        frequency={synthParams.filterFreq}
                        q={synthParams.filterQ}
                        onChange={updateSynthParams}
                    />

                    <EffectsPanel
                        delay={synthParams.delay}
                        reverb={synthParams.reverb}
                        distortion={synthParams.distortion}
                        onChange={updateSynthParams}
                    />
                </aside>

                {/* Center - Visualizer & Sequencer */}
                <section className="center-panel">
                    <div className="visualizer-section">
                        <div className="oscilloscope-container">
                            <span className="oscilloscope-label">WAVEFORM</span>
                            <Oscilloscope analyser={analyserRef.current} />
                        </div>
                    </div>

                    <StepSequencer
                        steps={steps}
                        setSteps={setSteps}
                        currentStep={currentStep}
                        onSave={savePattern}
                        onLoad={loadPattern}
                        onClear={clearPattern}
                        savedPatterns={savedPatterns}
                    />
                </section>

                {/* Right Panel - Drums */}
                <aside className="right-panel">
                    <DrumPad
                        audioCtx={audioCtxRef.current}
                        masterGain={filterRef.current}
                    />

                    <div className="octave-control">
                        <span className="oct-label">OCTAVE</span>
                        <div className="oct-buttons">
                            <button onClick={() => setOctave(o => Math.max(1, o - 1))}>−</button>
                            <span className="oct-value">{octave}</span>
                            <button onClick={() => setOctave(o => Math.min(7, o + 1))}>+</button>
                        </div>
                        <span className="oct-hint">Z/X keys</span>
                    </div>
                </aside>
            </main>

            {/* Bottom - Keyboard */}
            <footer className="keyboard-section">
                <div className="keyboard-info">
                    <span>Use keyboard: A-J white keys, W/E/T/Y/U/O/P black keys | SPACE = Play/Stop</span>
                </div>
                <PianoKeyboard
                    octave={octave}
                    onNoteOn={playNote}
                    onNoteOff={stopNote}
                    activeNotes={activeNotes}
                />
            </footer>
        </div>
    );
}

export default App;
