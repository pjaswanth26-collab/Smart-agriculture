// Present the same lifecycle as browser recognition so voice turns share one controller.
export function createLocalRecognition(browser, transcribe) {
  let recording
  let stream
  let timer
  let canceled = false
  const request = new AbortController()
  const releaseMicrophone = () => {
    clearTimeout(timer)
    stream?.getTracks().forEach(track => track.stop())
    stream = null
  }

  const engine = {
    async start() {
      try {
        stream = await browser.navigator.mediaDevices.getUserMedia({ audio: true })
        if (canceled) return releaseMicrophone()
        const chunks = []
        recording = new browser.MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' })
        recording.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
        recording.onerror = () => {
          releaseMicrophone()
          engine.onerror?.({ error: 'audio-capture' })
        }
        recording.onstop = async () => {
          releaseMicrophone()
          if (canceled) return
          engine.onprocessing?.()
          try {
            const clip = new Blob(chunks, { type: 'audio/webm' })
            const transcript = await transcribe(clip, engine.lang.split('-')[0], request.signal)
            if (canceled) return
            engine.onresult?.({ results: [{ 0: { transcript }, isFinal: true }] })
            await engine.onend?.()
          } catch (cause) {
            if (!canceled) engine.onerror?.({ cause })
          }
        }
        recording.start()
        timer = setTimeout(() => engine.stop(), 25000)
        engine.onstart?.()
      } catch (error) {
        releaseMicrophone()
        if (!canceled) engine.onerror?.({
          error: error.name === 'NotAllowedError' ? 'not-allowed' : 'audio-capture',
        })
      }
    },
    stop() {
      if (recording?.state === 'recording') recording.stop()
    },
    abort() {
      canceled = true
      request.abort()
      engine.stop()
      releaseMicrophone()
      engine.onend?.()
    },
  }
  return engine
}
