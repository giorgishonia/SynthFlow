import { useRef, useCallback, useState } from 'react';
import { createOscillatorNode, createGainNode, createFilterNode } from '../audio/nodeFactory';

/**
 * Web Audio API კონტექსტისა და კვანძების სამართავი hook-ი
 */
export function useAudioContext() {
    const audioCtxRef = useRef(null);
    const analyserRef = useRef(null);
    const audioNodesRef = useRef(new Map()); // nodeId -> Web Audio Node კვანძი
    const [isRunning, setIsRunning] = useState(false);

    // აუდიო კონტექსტის ინიციალიზაცია ან განახლება (მოითხოვს მომხმარებლის ჟესტს)
    const initAudio = useCallback(() => {
        if (!audioCtxRef.current) {
            audioCtxRef.current = new (window.AudioContext || window.webkitAudioContext)();

            // ოსცილოსკოპისთვის ანალიზატორის შექმნა
            analyserRef.current = audioCtxRef.current.createAnalyser();
            analyserRef.current.fftSize = 2048;
            analyserRef.current.connect(audioCtxRef.current.destination);
        }

        if (audioCtxRef.current.state === 'suspended') {
            audioCtxRef.current.resume();
        }

        setIsRunning(audioCtxRef.current.state === 'running');
        return audioCtxRef.current;
    }, []);

    // აუდიო კვანძის შექმნა ვიზუალური კვანძისთვის
    const createAudioNode = useCallback((nodeId, nodeType, settings = {}) => {
        const ctx = audioCtxRef.current;
        if (!ctx) return null;

        let audioNode;
        switch (nodeType) {
            case 'oscillator':
                audioNode = createOscillatorNode(ctx, settings);
                break;
            case 'gain':
                audioNode = createGainNode(ctx, settings);
                break;
            case 'filter':
                audioNode = createFilterNode(ctx, settings);
                break;
            case 'output':
                // გამომავალი კვანძი უკავშირდება ანალიზატორს (რომელიც უკავშირდება დანიშნულების ადგილს)
                audioNode = analyserRef.current;
                break;
            default:
                return null;
        }

        audioNodesRef.current.set(nodeId, audioNode);
        return audioNode;
    }, []);

    // აუდიო კვანძის მიღება მისი ვიზუალური კვანძის ID-ით
    const getAudioNode = useCallback((nodeId) => {
        return audioNodesRef.current.get(nodeId);
    }, []);

    // ორი აუდიო კვანძის დაკავშირება
    const connectNodes = useCallback((sourceId, targetId) => {
        const sourceNode = audioNodesRef.current.get(sourceId);
        const targetNode = audioNodesRef.current.get(targetId);

        if (sourceNode && targetNode) {
            try {
                sourceNode.connect(targetNode);
                return true;
            } catch (e) {
                console.error('Failed to connect nodes:', e);
                return false;
            }
        }
        return false;
    }, []);

    // ორი აუდიო კვანძის გათიშვა
    const disconnectNodes = useCallback((sourceId, targetId) => {
        const sourceNode = audioNodesRef.current.get(sourceId);
        const targetNode = audioNodesRef.current.get(targetId);

        if (sourceNode && targetNode) {
            try {
                sourceNode.disconnect(targetNode);
                return true;
            } catch (e) {
                console.error('Failed to disconnect nodes:', e);
                return false;
            }
        }
        return false;
    }, []);

    // აუდიო კვანძის წაშლა
    const removeAudioNode = useCallback((nodeId) => {
        const audioNode = audioNodesRef.current.get(nodeId);
        if (audioNode) {
            try {
                // ოსცილატორების გაჩერება გათიშვამდე
                if (audioNode.stop) {
                    audioNode.stop();
                }
                audioNode.disconnect();
            } catch (e) {
                // გასუფთავების დროს შეცდომების იგნორირება
            }
            audioNodesRef.current.delete(nodeId);
        }
    }, []);

    // ანალიზატორის მიღება ოსცილოსკოპისთვის
    const getAnalyser = useCallback(() => {
        return analyserRef.current;
    }, []);

    // აუდიოს ჩართვა/გამორთვა
    const toggleAudio = useCallback(() => {
        if (!audioCtxRef.current) {
            initAudio();
            setIsRunning(true);
        } else if (audioCtxRef.current.state === 'running') {
            audioCtxRef.current.suspend();
            setIsRunning(false);
        } else {
            audioCtxRef.current.resume();
            setIsRunning(true);
        }
    }, [initAudio]);

    return {
        initAudio,
        createAudioNode,
        getAudioNode,
        connectNodes,
        disconnectNodes,
        removeAudioNode,
        getAnalyser,
        toggleAudio,
        isRunning,
        audioCtx: audioCtxRef.current
    };
}
