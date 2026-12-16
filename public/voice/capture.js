// Render thread, mono PCM16. Average the device samples in each output
// interval, then post 40 ms frames instead of one message per render quantum.
class SideTableCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.rate = options?.processorOptions?.rate === 16000 ? 16000 : 24000;
    this.chunk = new Int16Array(this.rate / 25);
    this.index = this.phase = this.sum = this.count = 0;
  }
  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input) return true;
    for (const value of input) {
      this.sum += value;
      this.count++;
      this.phase += this.rate;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      this.chunk[this.index++] = Math.round(
        32767 * Math.max(-1, Math.min(1, this.sum / this.count)),
      );
      this.sum = this.count = 0;
      if (this.index === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer, [this.chunk.buffer]);
        this.chunk = new Int16Array(this.rate / 25);
        this.index = 0;
      }
    }
    return true;
  }
}
registerProcessor("side-table-capture", SideTableCapture);
