import { BlobSource, BufferTarget, Conversion, Input, MP4, Mp4OutputFormat, Output, WEBM, WebMOutputFormat } from "mediabunny";

const formats = [MP4, WEBM];

export function videoProfile(width: number, height: number, duration: number, budget: number, hasAudio: boolean) {
  const available = Math.floor(budget * 8 * 0.9 / duration) - (hasAudio ? 180_000 : 0);
  const edge = available >= 5_000_000 ? 1920 : 1280;
  const scale = Math.min(1, edge / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round(n * scale / 2) * 2);
  const w = even(width);
  const h = even(height);
  // Evita degradar detalhes quando o limite de envio exigiria compressão excessiva.
  const desired = Math.min(5_000_000, Math.max(950_000, w * h * 3));
  const bitrate = Math.min(desired, Math.max(Math.floor(desired * 0.68), available));
  return { w, h, bitrate };
}

export async function compressVideo(file: File, budget: number, progress: (percent: number) => void, signal: AbortSignal) {
  if (file.size < 512 * 1024 || !globalThis.VideoEncoder || !globalThis.VideoDecoder) return file;
  const source = new Input({ source: new BlobSource(file), formats });
  try {
    const [videos, audio, format] = await Promise.all([source.getVideoTracks(), source.getAudioTracks(), source.getFormat()]);
    if (videos.length !== 1 || audio.length > 1) return file;
    const [track] = videos;
    const [width, height, duration, hdr, stats] = await Promise.all([
      track.getDisplayWidth(), track.getDisplayHeight(), source.computeDuration(),
      track.hasHighDynamicRange(), track.computePacketStats(90),
    ]);
    if (!Number.isFinite(duration) || duration <= 0 || duration > 120 || hdr || signal.aborted) return file;

    const { w, h, bitrate } = videoProfile(width, height, duration, budget, audio.length > 0);
    if (file.size * 8 / duration < bitrate * 1.25) return file;

    const mp4 = format === MP4;
    const target = new BufferTarget();
    const output = new Output({ format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
    const conversion = await Conversion.init({
      input: source, output, showWarnings: false,
      video: {
        codec: mp4 ? "avc" : "vp9", width: w, height: h, fit: "contain",
        frameRate: stats.averagePacketRate > 31 ? 30 : undefined,
        allowTransformationMetadata: false, forceTranscode: true, bitrate,
      },
    });
    if (!conversion.isValid || conversion.discardedTracks.length || signal.aborted) return file;
    const cancel = () => { void conversion.cancel().catch(() => undefined); };
    signal.addEventListener("abort", cancel, { once: true });
    conversion.onProgress = value => progress(Math.max(0, Math.min(99, Math.round(value * 100))));
    try {
      await conversion.execute();
    } finally {
      signal.removeEventListener("abort", cancel);
    }
    const buffer = target.buffer;
    if (!buffer || signal.aborted || buffer.byteLength > file.size * 0.88) return file;

    const result = new File([buffer], file.name, { type: mp4 ? "video/mp4" : "video/webm", lastModified: file.lastModified });
    const check = new Input({ source: new BlobSource(result), formats });
    try {
      const video = await check.getPrimaryVideoTrack();
      const sound = await check.getAudioTracks();
      if (!video || sound.length !== audio.length || await video.getDisplayWidth() !== w || await video.getDisplayHeight() !== h) return file;
      const tracks = [track, ...audio];
      const converted = [video, ...sound];
      for (const [index, original] of tracks.entries()) {
        const before = await original.computeDuration();
        const after = await converted[index].computeDuration();
        if (!Number.isFinite(after) || after <= 0 || Math.abs(before - after) > 0.15) return file;
      }
      return result;
    } finally {
      check.dispose();
    }
  } finally {
    source.dispose();
  }
}
