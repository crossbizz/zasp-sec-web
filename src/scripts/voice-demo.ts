export function setupVoiceDemo(root: HTMLElement): void {
  const button = root.querySelector<HTMLButtonElement>('[data-voice-play]');
  const status = root.querySelector<HTMLElement>('[data-voice-status]');
  const turns = Array.from(root.querySelectorAll<HTMLElement>('[data-voice-turn]')).flatMap((element) => {
    const line = element.querySelector('[data-voice-line]')?.textContent?.trim();
    return line ? [{ element, line }] : [];
  });
  const speech = window.speechSynthesis;
  if (!button || !status || !turns.length || !speech || typeof window.SpeechSynthesisUtterance !== 'function') return;

  const playButton = button;
  const audioStatus = status;
  const playLabel = playButton.textContent;
  let active: SpeechSynthesisUtterance | undefined;

  function reset(message: string): void {
    active = undefined;
    root.querySelector('[data-voice-current]')?.removeAttribute('data-voice-current');
    playButton.textContent = playLabel;
    audioStatus.textContent = message;
  }

  function stop(message: string): void {
    if (!active) return;
    reset(message);
    speech.cancel();
  }

  function playTurn(index: number, voice: SpeechSynthesisVoice): void {
    const turn = turns[index];
    if (!turn) {
      reset('Audio finished.');
      return;
    }

    const utterance = new window.SpeechSynthesisUtterance(turn.line);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.96;
    utterance.pitch = turn.element.dataset.voiceSpeaker === 'Agent' ? 0.88 : 1.1;
    utterance.onstart = () => {
      if (active === utterance) turn.element.setAttribute('data-voice-current', '');
    };
    utterance.onend = () => {
      if (active !== utterance) return;
      turn.element.removeAttribute('data-voice-current');
      playTurn(index + 1, voice);
    };
    utterance.onerror = () => {
      if (active === utterance) reset('Audio could not play. You can read the call above.');
    };

    active = utterance;
    try {
      speech.speak(utterance);
    } catch {
      reset('Audio could not play. You can read the call above.');
    }
  }

  // Some browsers populate the installed voices after getVoices is first called.
  speech.getVoices();
  playButton.hidden = false;
  playButton.addEventListener('click', () => {
    if (active) {
      stop('Audio stopped.');
      return;
    }

    const voices = speech.getVoices().filter((voice) => voice.localService && /^en(?:[-_]|$)/i.test(voice.lang));
    const voice = voices.find((candidate) => candidate.default) ?? voices[0];
    if (!voice) {
      audioStatus.textContent = 'Audio needs an English voice installed on this device. You can read the call above.';
      return;
    }

    playButton.textContent = 'Stop audio';
    audioStatus.textContent = 'Playing the sample call.';
    playTurn(0, voice);
  });

  window.addEventListener('pagehide', () => stop(''));
}
