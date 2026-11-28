const tasks = {
  word: { type: '单词练习', text: 'hello', hint: '试着清楚地读出这个词。' },
  sentence: { type: '重点句练习', text: 'My name is Amy.', hint: '先听示范，再完整读出句子。' },
  dialogue: { type: '简短对话', text: 'My name is Amy.', hint: '听到 “What is your name?” 后，用这句话回答。' }
};
const $ = id => document.getElementById(id);
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let current = 'word', recordingTask = 'word', recorder, stream, chunks = [], audioUrl, recognition, heard = '', recognitionDone = false;
let progress = JSON.parse(localStorage.getItem('english-practice-progress') || '{"attempts":0,"practised":[]}');

function renderProgress() {
  $('progressText').textContent = progress.attempts ? `已完成 ${progress.attempts} 次朗读，练过 ${progress.practised.length} 类内容。可以继续重读或选择其他练习。` : '还没有练习记录。';
}
function showFeedback(title, message, uncertain = false) {
  const box = $('feedback');
  box.replaceChildren();
  const heading = document.createElement('strong'); heading.textContent = title;
  const body = document.createElement('span'); body.textContent = message;
  box.append(heading, body); box.hidden = false; box.classList.toggle('warn', uncertain);
}
function selectTask(key) {
  current = key;
  document.querySelectorAll('.tab').forEach(button => {
    const active = button.dataset.task === key;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  $('taskType').textContent = tasks[key].type;
  $('targetText').textContent = tasks[key].text;
  $('taskHint').textContent = tasks[key].hint;
  $('feedback').hidden = true;
  $('status').textContent = '准备好了就开始。';
}
function speak(text) {
  if (!window.speechSynthesis) return $('status').textContent = '此浏览器暂不支持示范语音。';
  speechSynthesis.cancel();
  const voice = new SpeechSynthesisUtterance(text); voice.lang = 'en-US'; voice.rate = .78;
  speechSynthesis.speak(voice);
}
function normalize(text) { return text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim(); }
function evaluate(transcript, target) {
  const said = normalize(transcript), expected = normalize(target);
  if (!said) return { title: '请再读一遍', message: '这次没能听清。靠近麦克风，放慢一点再试。', uncertain: true };
  if (said === expected) return { title: '词句识别一致', message: `识别到：“${transcript}”。可以继续练习下一项；此结果不代表所有发音都准确。`, uncertain: false };
  const saidWords = new Set(said.split(' '));
  const missing = expected.split(' ').find(word => !saidWords.has(word));
  if (missing) return { title: `再练练 “${missing}”`, message: `识别到：“${transcript}”。先听示范，再重读整句。语音识别无法确认具体音素问题。`, uncertain: true };
  return { title: '请再读一遍', message: `识别到：“${transcript}”。结果与目标句不完全一致，先听示范再试一次。`, uncertain: true };
}
async function startRecording() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return $('status').textContent = '此浏览器不支持录音，请换用支持麦克风的现代浏览器。';
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch { return $('status').textContent = '没有获得麦克风权限，无法录音。'; }
  chunks = []; heard = ''; recognitionDone = false; recordingTask = current;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  $('playBtn').disabled = true; $('feedback').hidden = true;
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
  recorder.onstop = () => {
    audioUrl = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
    $('playBtn').disabled = false;
    stream.getTracks().forEach(track => track.stop()); stream = null;
    progress.attempts++; if (!progress.practised.includes(recordingTask)) progress.practised.push(recordingTask);
    localStorage.setItem('english-practice-progress', JSON.stringify(progress)); renderProgress();
    if (!SpeechRecognition) showFeedback('录音已完成', '可以回听并对照示范。此浏览器没有语音识别能力，因此不会自动判定读音。', true);
    else if (recognitionDone) { const result = evaluate(heard, tasks[recordingTask].text); showFeedback(result.title, result.message, result.uncertain); }
    else $('status').textContent = '正在整理识别结果…';
  };
  if (SpeechRecognition) {
    recognition = new SpeechRecognition(); recognition.lang = 'en-US'; recognition.interimResults = false; recognition.maxAlternatives = 1;
    recognition.onresult = event => { heard = event.results[0]?.[0]?.transcript || ''; };
    recognition.onend = () => { recognitionDone = true; if (recorder?.state === 'inactive') { const result = evaluate(heard, tasks[recordingTask].text); showFeedback(result.title, result.message, result.uncertain); $('status').textContent = '录音完成，可以回听或重读。'; } };
    try { recognition.start(); } catch { recognitionDone = true; }
  }
  recorder.start(); $('recordBtn').textContent = '结束录音'; $('recordBtn').classList.add('recording');
  $('status').textContent = '正在录音，读完后点“结束录音”。';
}
function stopRecording() {
  if (recorder?.state !== 'recording') return;
  recorder.stop(); try { recognition?.stop(); } catch {}
  $('recordBtn').textContent = '重新录音'; $('recordBtn').classList.remove('recording');
  $('status').textContent = '录音完成，可以回听或重读。';
}
document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => { if (recorder?.state === 'recording') { $('status').textContent = '请先结束录音，再切换练习。'; return; } selectTask(button.dataset.task); }));
$('listenBtn').addEventListener('click', () => speak(current === 'dialogue' ? 'What is your name? My name is Amy.' : tasks[current].text));
$('recordBtn').addEventListener('click', () => recorder?.state === 'recording' ? stopRecording() : startRecording());
$('playBtn').addEventListener('click', () => { if (audioUrl) new Audio(audioUrl).play(); });
$('resetBtn').addEventListener('click', () => { progress = { attempts: 0, practised: [] }; localStorage.removeItem('english-practice-progress'); renderProgress(); });
window.addEventListener('beforeunload', () => { if (audioUrl) URL.revokeObjectURL(audioUrl); stream?.getTracks().forEach(track => track.stop()); });
renderProgress();
