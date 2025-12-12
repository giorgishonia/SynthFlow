/**
 * აუდიო კვანძების ფაბრიკა - ქმნის Web Audio API კვანძებს
 * გაფართოებულია ADSR, LFO, ეფექტებით და დრამის ხმებით
 */

// ოსცილატორის კვანძის შექმნა
export function createOscillatorNode(audioCtx, settings = {}) {
    const osc = audioCtx.createOscillator();
    osc.type = settings.waveform || 'sine';
    osc.frequency.value = settings.frequency || 440;
    osc.detune.value = settings.detune || 0;
    return osc;
}

// გეინის კვანძის შექმნა
export function createGainNode(audioCtx, settings = {}) {
    const gain = audioCtx.createGain();
    gain.gain.value = settings.gain ?? 0.5;
    return gain;
}

// ფილტრის კვანძის შექმნა
export function createFilterNode(audioCtx, settings = {}) {
    const filter = audioCtx.createBiquadFilter();
    filter.type = settings.filterType || 'lowpass';
    filter.frequency.value = settings.frequency || 1000;
    filter.Q.value = settings.q || 1;
    return filter;
}

// დილეის კვანძის შექმნა
export function createDelayNode(audioCtx, settings = {}) {
    const delay = audioCtx.createDelay(5.0);
    delay.delayTime.value = settings.delayTime || 0.3;

    // უკუკავშირის ციკლის შექმნა
    const feedback = audioCtx.createGain();
    feedback.gain.value = settings.feedback || 0.4;

    const wetGain = audioCtx.createGain();
    wetGain.gain.value = settings.wet || 0.5;

    const dryGain = audioCtx.createGain();
    dryGain.gain.value = 1 - (settings.wet || 0.5);

    // უკუკავშირის ციკლის დაკავშირება
    delay.connect(feedback);
    feedback.connect(delay);

    return { delay, feedback, wetGain, dryGain, input: delay, output: wetGain };
}

// რევერბის შექმნა კონვოლვერის გამოყენებით
export function createReverbNode(audioCtx, settings = {}) {
    const convolver = audioCtx.createConvolver();
    const wetGain = audioCtx.createGain();
    wetGain.gain.value = settings.wet || 0.3;

    // იმპულსური რეაქციის გენერირება
    const duration = settings.decay || 2;
    const sampleRate = audioCtx.sampleRate;
    const length = sampleRate * duration;
    const impulse = audioCtx.createBuffer(2, length, sampleRate);

    for (let channel = 0; channel < 2; channel++) {
        const channelData = impulse.getChannelData(channel);
        for (let i = 0; i < length; i++) {
            channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, duration);
        }
    }

    convolver.buffer = impulse;
    convolver.connect(wetGain);

    return { convolver, wetGain, input: convolver, output: wetGain };
}

// დისტორშენის კვანძის შექმნა
export function createDistortionNode(audioCtx, settings = {}) {
    const distortion = audioCtx.createWaveShaper();
    const amount = settings.amount || 50;

    // დისტორშენის მრუდის გენერირება
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;

    for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }

    distortion.curve = curve;
    distortion.oversample = '4x';

    return distortion;
}

// კომპრესორის კვანძის შექმნა
export function createCompressorNode(audioCtx, settings = {}) {
    const compressor = audioCtx.createDynamicsCompressor();
    compressor.threshold.value = settings.threshold || -24;
    compressor.knee.value = settings.knee || 30;
    compressor.ratio.value = settings.ratio || 12;
    compressor.attack.value = settings.attack || 0.003;
    compressor.release.value = settings.release || 0.25;
    return compressor;
}

// LFO (დაბალი სიხშირის ოსცილატორი) შექმნა
export function createLFONode(audioCtx, settings = {}) {
    const lfo = audioCtx.createOscillator();
    lfo.type = settings.waveform || 'sine';
    lfo.frequency.value = settings.rate || 2;

    const lfoGain = audioCtx.createGain();
    lfoGain.gain.value = settings.depth || 100;

    lfo.connect(lfoGain);
    lfo.start();

    return { lfo, lfoGain, output: lfoGain };
}

// ნოტების სიხშირეები კლავიატურისთვის
export const NOTE_FREQUENCIES = {
    'C': [16.35, 32.70, 65.41, 130.81, 261.63, 523.25, 1046.50, 2093.00, 4186.01],
    'C#': [17.32, 34.65, 69.30, 138.59, 277.18, 554.37, 1108.73, 2217.46, 4434.92],
    'D': [18.35, 36.71, 73.42, 146.83, 293.66, 587.33, 1174.66, 2349.32, 4698.63],
    'D#': [19.45, 38.89, 77.78, 155.56, 311.13, 622.25, 1244.51, 2489.02, 4978.03],
    'E': [20.60, 41.20, 82.41, 164.81, 329.63, 659.25, 1318.51, 2637.02, 5274.04],
    'F': [21.83, 43.65, 87.31, 174.61, 349.23, 698.46, 1396.91, 2793.83, 5587.65],
    'F#': [23.12, 46.25, 92.50, 185.00, 369.99, 739.99, 1479.98, 2959.96, 5919.91],
    'G': [24.50, 49.00, 98.00, 196.00, 392.00, 783.99, 1567.98, 3135.96, 6271.93],
    'G#': [25.96, 51.91, 103.83, 207.65, 415.30, 830.61, 1661.22, 3322.44, 6644.88],
    'A': [27.50, 55.00, 110.00, 220.00, 440.00, 880.00, 1760.00, 3520.00, 7040.00],
    'A#': [29.14, 58.27, 116.54, 233.08, 466.16, 932.33, 1864.66, 3729.31, 7458.62],
    'B': [30.87, 61.74, 123.47, 246.94, 493.88, 987.77, 1975.53, 3951.07, 7902.13]
};

// ნოტის სიხშირის მიღება
export function getNoteFrequency(note, octave = 4) {
    const noteName = note.replace(/\d/g, '');
    return NOTE_FREQUENCIES[noteName]?.[octave] || 440;
}

// ADSR კონვერტი
export function applyADSR(audioCtx, gainNode, settings = {}) {
    const now = audioCtx.currentTime;
    const attack = settings.attack || 0.01;
    const decay = settings.decay || 0.1;
    const sustain = settings.sustain || 0.7;
    const release = settings.release || 0.3;
    const maxGain = settings.maxGain || 0.5;

    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(0, now);
    gainNode.gain.linearRampToValueAtTime(maxGain, now + attack);
    gainNode.gain.linearRampToValueAtTime(maxGain * sustain, now + attack + decay);

    return {
        triggerRelease: () => {
            const releaseTime = audioCtx.currentTime;
            gainNode.gain.cancelScheduledValues(releaseTime);
            gainNode.gain.setValueAtTime(gainNode.gain.value, releaseTime);
            gainNode.gain.linearRampToValueAtTime(0, releaseTime + release);
            return release;
        }
    };
}

// დრამის ხმების გენერატორები
export function createKick(audioCtx, time = 0) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(0.01, time + 0.5);

    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);

    osc.connect(gain);
    osc.start(time);
    osc.stop(time + 0.5);

    return gain;
}

export function createSnare(audioCtx, time = 0) {
    // ხმაურის კომპონენტი
    const noiseBuffer = audioCtx.createBuffer(1, audioCtx.sampleRate * 0.2, audioCtx.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseData.length; i++) {
        noiseData[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = noiseBuffer;

    const noiseFilter = audioCtx.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = 1000;

    const noiseGain = audioCtx.createGain();
    noiseGain.gain.setValueAtTime(1, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);

    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noise.start(time);

    // ტანის კომპონენტი
    const osc = audioCtx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(100, time);
    osc.frequency.exponentialRampToValueAtTime(50, time + 0.1);

    const oscGain = audioCtx.createGain();
    oscGain.gain.setValueAtTime(0.7, time);
    oscGain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

    osc.connect(oscGain);
    osc.start(time);
    osc.stop(time + 0.2);

    // შერევა
    const output = audioCtx.createGain();
    noiseGain.connect(output);
    oscGain.connect(output);

    return output;
}

export function createHiHat(audioCtx, time = 0, open = false) {
    const fundamental = 40;
    const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
    const output = audioCtx.createGain();

    const bandpass = audioCtx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 10000;

    const highpass = audioCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 7000;

    ratios.forEach(ratio => {
        const osc = audioCtx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = fundamental * ratio;
        osc.connect(bandpass);
        osc.start(time);
        osc.stop(time + (open ? 0.3 : 0.08));
    });

    const gain = audioCtx.createGain();
    const duration = open ? 0.3 : 0.08;
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + duration);

    bandpass.connect(highpass);
    highpass.connect(gain);
    gain.connect(output);

    return output;
}

// სინთეზატორის პრესეტები
export const SYNTH_PRESETS = {
    lead: {
        name: 'Saw Lead',
        waveform: 'sawtooth',
        attack: 0.01,
        decay: 0.1,
        sustain: 0.8,
        release: 0.2,
        filterFreq: 2000,
        filterQ: 2
    },
    pad: {
        name: 'Soft Pad',
        waveform: 'sine',
        attack: 0.5,
        decay: 0.3,
        sustain: 0.6,
        release: 1.0,
        filterFreq: 800,
        filterQ: 0.5
    },
    bass: {
        name: 'Sub Bass',
        waveform: 'sine',
        attack: 0.01,
        decay: 0.05,
        sustain: 0.9,
        release: 0.1,
        filterFreq: 500,
        filterQ: 1
    },
    pluck: {
        name: 'Pluck',
        waveform: 'triangle',
        attack: 0.001,
        decay: 0.2,
        sustain: 0.1,
        release: 0.3,
        filterFreq: 3000,
        filterQ: 3
    },
    wobble: {
        name: 'Wobble Bass',
        waveform: 'sawtooth',
        attack: 0.01,
        decay: 0.1,
        sustain: 0.8,
        release: 0.2,
        filterFreq: 400,
        filterQ: 8,
        lfoRate: 4,
        lfoDepth: 300
    },
    acid: {
        name: 'Acid',
        waveform: 'sawtooth',
        attack: 0.001,
        decay: 0.15,
        sustain: 0.4,
        release: 0.1,
        filterFreq: 300,
        filterQ: 15
    },
    organ: {
        name: 'Organ',
        waveform: 'sine',
        attack: 0.01,
        decay: 0.1,
        sustain: 1.0,
        release: 0.1,
        filterFreq: 5000,
        filterQ: 0.5
    },
    strings: {
        name: 'Strings',
        waveform: 'sawtooth',
        attack: 0.8,
        decay: 0.3,
        sustain: 0.7,
        release: 0.8,
        filterFreq: 1500,
        filterQ: 1
    }
};

// განახლების ფუნქციები
export function updateOscillator(oscNode, settings) {
    if (settings.waveform !== undefined) oscNode.type = settings.waveform;
    if (settings.frequency !== undefined) oscNode.frequency.value = settings.frequency;
    if (settings.detune !== undefined) oscNode.detune.value = settings.detune;
}

export function updateGain(gainNode, settings) {
    if (settings.gain !== undefined) gainNode.gain.value = settings.gain;
}

export function updateFilter(filterNode, settings) {
    if (settings.filterType !== undefined) filterNode.type = settings.filterType;
    if (settings.frequency !== undefined) filterNode.frequency.value = settings.frequency;
    if (settings.q !== undefined) filterNode.Q.value = settings.q;
}
