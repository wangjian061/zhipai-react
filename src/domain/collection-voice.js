// Web Speech announcer mirroring iOS FaceCheckVoiceAnnouncer semantics.
// Single active utterance, cooldown deduplication, countdown ticks, and clean cancel.
const VOICE_COOLDOWN_MS = 3200;

class CollectionVoiceAnnouncer {
  constructor() {
    this.enabled = true;
    this.speaking = false;
    this.lastRuleCode = null;
    this.lastSpokenAt = 0;
    this.generation = 0;
    this.fallbackTimer = null;
  }

  get supported() {
    return (
      typeof window !== "undefined" &&
      typeof window.speechSynthesis !== "undefined" &&
      typeof window.SpeechSynthesisUtterance === "function"
    );
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    if (!this.enabled) this.cancel();
  }

  cancel() {
    this.generation += 1;
    this.speaking = false;
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.supported) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }
  }

  reset() {
    this.cancel();
    this.lastRuleCode = null;
    this.lastSpokenAt = 0;
  }

  speak(text, { ruleCode = null, force = false, onFinished } = {}) {
    const clean = String(text || "").trim();
    if (!this.enabled || !clean || !this.supported) {
      onFinished?.();
      return false;
    }
    const now = Date.now();
    if (
      !force &&
      ruleCode &&
      ruleCode === this.lastRuleCode &&
      now - this.lastSpokenAt < VOICE_COOLDOWN_MS
    ) {
      onFinished?.();
      return false;
    }
    if (!force && this.speaking) {
      onFinished?.();
      return false;
    }
    this.cancel();
    const gen = this.generation;
    this.speaking = true;
    if (ruleCode) {
      this.lastRuleCode = ruleCode;
      this.lastSpokenAt = now;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (this.fallbackTimer) {
        clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      if (this.generation !== gen) return;
      this.speaking = false;
      onFinished?.();
    };
    try {
      const utterance = new window.SpeechSynthesisUtterance(clean);
      utterance.lang = "zh-CN";
      utterance.rate = 1.04;
      utterance.onend = finish;
      utterance.onerror = finish;
      // Guard against browser speechSynthesis engines that never fire onend.
      this.fallbackTimer = setTimeout(
        finish,
        Math.min(6000, Math.max(1800, clean.length * 240 + 900)),
      );
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (_) {
      finish();
      return false;
    }
  }

  announceCountdown(seconds) {
    return this.speak(`${seconds}`, { force: true });
  }
}

export const collectionVoice = new CollectionVoiceAnnouncer();
