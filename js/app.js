// TCF Canada 口语模拟考试 - 主程序

// ==================== 全局变量 ====================
let tache2Data = [];
let tache3Data = [];
let currentTask = null;
let currentCategory = null;
let currentTopic = null;
let apiKey = localStorage.getItem('tcf_api_key') || '';
let isCustomQuestion = false;

// 计时器变量
let timerInterval = null;
let currentTime = 0;
let currentPhase = ''; // 'playing', 'preparing', 'answering'

// 语音识别
let recognition = null;
let isRecording = false;
let finalTranscript = ''; // 累加所有识别内容
let lastRecognized = ''; // 上一次识别的内容，用于去重

// ==================== 初始化 ====================
document.addEventListener('DOMContentLoaded', async () => {
    await loadData();
    initSpeechRecognition();
});

// 加载数据
async function loadData() {
    try {
        const [t2, t3] = await Promise.all([
            fetch('data/tache2.json').then(r => r.json()),
            fetch('data/tache3.json').then(r => r.json())
        ]);
        tache2Data = t2;
        tache3Data = t3;
        console.log(`加载完成: Tâche 2 (${t2.length}题), Tâche 3 (${t3.length}题)`);
    } catch (e) {
        console.error('加载数据失败:', e);
        alert('加载数据失败，请确保JSON文件存在');
    }
}

// 初始化语音识别
function initSpeechRecognition() {
    if ('webkitSpeechRecognition' in window) {
        recognition = new webkitSpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'fr-FR';

        recognition.onresult = (event) => {
            // 只获取最后一个isFinal的结果（最新的）
            let newText = '';
            for (let i = event.results.length - 1; i >= 0; i--) {
                if (event.results[i].isFinal) {
                    newText = event.results[i][0].transcript;
                    break;
                }
            }

            if (newText && newText !== lastRecognized) {
                console.log('新识别:', newText);

                let formattedText = newText.charAt(0).toUpperCase() + newText.slice(1);
                let sentences = formattedText.split(/(?<=[.!?;])\s*/);
                sentences.forEach(s => {
                    if (s.trim()) {
                        finalTranscript += s.trim() + '\n\n';
                    }
                });
                lastRecognized = newText;

                if (currentTask === 't2') {
                    document.getElementById('answer-text').value = finalTranscript;
                } else if (currentTask === 't3') {
                    document.getElementById('task3-answer-text').value = finalTranscript;
                }
            }
        };

        recognition.onerror = (event) => {
            console.error('语音识别错误:', event.error);
            updateRecordStatus('识别出错: ' + event.error, false);
        };

        recognition.onend = () => {
            if (isRecording) {
                // 如果还在录音状态，自动重启
                try {
                    recognition.start();
                } catch (e) {
                    console.log('语音识别重启失败');
                }
            }
        };
    } else {
        console.warn('浏览器不支持语音识别');
    }
}

// ==================== 页面导航 ====================
function showSection(id) {
    document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
    document.getElementById(id).classList.remove('hidden');
}

function goBack() {
    if (currentTask === 't2') {
        if (currentTopic) {
            showSection('task2-topics');
            currentTopic = null;
        } else if (currentCategory) {
            showSection('task2-categories');
            currentCategory = null;
        } else if (!document.getElementById('task2-categories').classList.contains('hidden')) {
            goToMainMenu();
        } else {
            showCategories();
            showSection('task2-categories');
        }
    } else if (currentTask === 't3') {
        showTask3Categories();
    } else if (currentTask === 'writing1') {
        if (currentTopic) {
            showWriting1Menu();
        } else {
            goToMainMenu();
        }
    } else if (currentTask === 'writing2') {
        if (currentTopic) {
            showWriting2Menu();
        } else {
            goToMainMenu();
        }
    } else {
        goToMainMenu();
    }
}

function goToMainMenu() {
    currentTask = null;
    currentCategory = null;
    currentTopic = null;
    stopTimer();
    stopRecording();

    // 重置按钮文本
    const playBtn = document.getElementById('task3-play-btn');
    if (playBtn) playBtn.textContent = '🔊 播放题目';

    showSection('main-menu');
}

// ==================== Tâche 2 功能 ====================
function showTask2Menu() {
    currentTask = 't2';
    showCategories();
    showSection('task2-categories');
}

function showTask2CustomInput() {
    currentTask = 't2';
    currentCategory = null;
    currentTopic = null;
    document.getElementById('task2-custom-text').value = '';
    showSection('task2-custom-input');
}

function startTask2CustomExam() {
    const text = document.getElementById('task2-custom-text').value.trim();
    if (!text) {
        alert('请先粘贴法语题目');
        return;
    }
    currentTopic = { french: text, chinese: '', number: '自定义' };
    isCustomQuestion = true;
    currentTime = 0;
    document.getElementById('exam-timer').textContent = '00:00';
    document.getElementById('exam-title').textContent = 'Tâche 2 - 自定义题目';
    document.getElementById('french-text').textContent = currentTopic.french;
    document.getElementById('chinese-text').textContent = '';
    document.getElementById('chinese-text').style.display = 'none';
    document.getElementById('answer-text').value = '';
    document.getElementById('record-status').textContent = '点击"播放题目"开始';
    currentPhase = 'playing';
    document.getElementById('play-btn').classList.remove('hidden');
    document.getElementById('start-btn').classList.add('hidden');
    document.getElementById('answer-btn').classList.add('hidden');
    document.getElementById('submit-btn').classList.add('hidden');
    document.getElementById('show-translation-btn').classList.add('hidden');
    updatePhaseIndicator();
    showSection('task2-exam');
}

function showCategories() {
    const categories = [
        { id: 'S1', name: '住房 (Logement)', topics: [] },
        { id: 'S2_1', name: '工作 (Travail)', topics: [] },
        { id: 'S2_2', name: '学习 (Études)', topics: [] },
        { id: 'S3_1', name: '旅行 (Voyages)', topics: [] },
        { id: 'S3_2', name: '交通 (Transports)', topics: [] },
        { id: 'S4_1', name: '娱乐 (Loisirs)', topics: [] },
        { id: 'S4_2', name: '文化 (Culture)', topics: [] },
        { id: 'S5_1', name: '聚会 (Vie sociale)', topics: [] },
        { id: 'S5_2', name: '社交 (Invitations)', topics: [] },
        { id: 'S6_1', name: '帮忙 (Aide)', topics: [] },
        { id: 'S6_2', name: '托管服务 (Services)', topics: [] },
        { id: 'S7_1', name: '志愿 (Bénévolat)', topics: [] },
        { id: 'S7_2', name: '加拿大社会 (Société)', topics: [] },
        { id: 'S8', name: '二手交易 (Achat/Vente)', topics: [] }
    ];

    // 根据关键词分类题目
    tache2Data.forEach(topic => {
        const text = topic.french.toLowerCase();
        let cat = 'S5_2';

        if (text.includes('enfant') || text.includes('baby-sitter') || text.includes('fille') || text.includes('garçon')) {
            cat = 'S6_2';
        } else if (text.includes('fête') || text.includes('anniversaire') || text.includes('mariage')) {
            cat = 'S5_1';
        } else if (text.includes('cinéma') || text.includes('film') || text.includes('série') || text.includes('zoo') || text.includes('aquarium')) {
            cat = 'S4_1';
        } else if (text.includes('musée') || text.includes('bibliothèque') || text.includes('théâtre') || text.includes('concert')) {
            cat = 'S4_2';
        } else if (text.includes('voyage') || text.includes('vacances') || text.includes('tourisme') || text.includes('ski') || text.includes('séjour')) {
            cat = 'S3_1';
        } else if (text.includes('vélo') || text.includes('transport') || text.includes('voiture') || text.includes('bus') || text.includes('train')) {
            cat = 'S3_2';
        } else if (text.includes('association') || text.includes('bénévolat')) {
            cat = 'S7_1';
        } else if (text.includes('animal') || text.includes('chien') || text.includes('chat') || text.includes('colis')) {
            cat = 'S6_1';
        } else if (text.includes('vendre') || text.includes('acheter') || text.includes('objets')) {
            cat = 'S8';
        } else if (text.includes('formation') || text.includes('cours') || text.includes('études') || text.includes('université')) {
            cat = 'S2_2';
        } else if (text.includes('travail') || text.includes('emploi') || text.includes('métier')) {
            cat = 'S2_1';
        } else if (text.includes('Canada') || text.includes('Québec') || text.includes('santé') || text.includes('Canadien')) {
            cat = 'S7_2';
        } else if (text.includes('ami') || text.includes('inviter')) {
            cat = 'S5_2';
        } else if (text.includes('location') || text.includes('louer') || text.includes('appartement') || text.includes('logement')) {
            cat = 'S1';
        }

        const category = categories.find(c => c.id === cat);
        if (category) {
            category.topics.push(topic);
        }
    });

    const grid = document.getElementById('category-grid');
    grid.innerHTML = `
        <div class="category-card" onclick="showTask2CustomInput()" style="border:2px dashed #8e44ad;">
            <h3>✏️ 自定义题目</h3>
            <span class="topic-count">粘贴法语题目练习</span>
        </div>
    ` + categories.map(cat => `
        <div class="category-card" onclick="selectCategory('${cat.id}', '${cat.name}')">
            <h3>${cat.name}</h3>
            <span class="topic-count">${cat.topics.length} 道题目</span>
        </div>
    `).join('');
}

function selectCategory(categoryId, categoryName) {
    currentCategory = categoryId;
    document.getElementById('category-title').textContent = categoryName;

    const text = categoryId.toLowerCase();
    let topics = [];

    tache2Data.forEach(topic => {
        const ft = topic.french.toLowerCase();
        let match = false;

        if (categoryId === 'S6_2' && (ft.includes('enfant') || ft.includes('baby-sitter') || ft.includes('fille') || ft.includes('garçon'))) match = true;
        else if (categoryId === 'S5_1' && (ft.includes('fête') || ft.includes('anniversaire') || ft.includes('mariage'))) match = true;
        else if (categoryId === 'S4_1' && (ft.includes('cinéma') || ft.includes('film') || ft.includes('série') || ft.includes('zoo') || ft.includes('aquarium'))) match = true;
        else if (categoryId === 'S4_2' && (ft.includes('musée') || ft.includes('bibliothèque') || ft.includes('théâtre') || ft.includes('concert'))) match = true;
        else if (categoryId === 'S3_1' && (ft.includes('voyage') || ft.includes('vacances') || ft.includes('tourisme') || ft.includes('ski') || ft.includes('séjour'))) match = true;
        else if (categoryId === 'S3_2' && (ft.includes('vélo') || ft.includes('transport') || ft.includes('voiture') || ft.includes('bus') || ft.includes('train'))) match = true;
        else if (categoryId === 'S7_1' && (ft.includes('association') || ft.includes('bénévolat'))) match = true;
        else if (categoryId === 'S6_1' && (ft.includes('animal') || ft.includes('chien') || ft.includes('chat') || ft.includes('colis'))) match = true;
        else if (categoryId === 'S8' && (ft.includes('vendre') || ft.includes('acheter') || ft.includes('objets'))) match = true;
        else if (categoryId === 'S2_2' && (ft.includes('formation') || ft.includes('cours') || ft.includes('études') || ft.includes('université'))) match = true;
        else if (categoryId === 'S2_1' && (ft.includes('travail') || ft.includes('emploi') || ft.includes('métier'))) match = true;
        else if (categoryId === 'S7_2' && (ft.includes('Canada') || ft.includes('Québec') || ft.includes('santé') || ft.includes('Canadien'))) match = true;
        else if (categoryId === 'S5_2' && (ft.includes('ami') || ft.includes('inviter'))) match = true;
        else if (categoryId === 'S1' && (ft.includes('location') || ft.includes('louer') || ft.includes('appartement') || ft.includes('logement'))) match = true;

        if (match) topics.push(topic);
    });

    const list = document.getElementById('topic-list');

    let html = '';

    const customQuestions = JSON.parse(localStorage.getItem('customQuestions_T2') || '[]');
    const filteredCustom = customQuestions.filter(q => q.category === categoryId);
    filteredCustom.forEach(topic => {
        const count = getPracticeCount(topic.number);
        const marks = count > 0 ? '<span class="topic-marked">✅</span><span class="topic-count-label">练习' + count + '次</span>' : '';
        html += `
        <div class="topic-card topic-card-custom" onclick="startTask2Exam('${topic.number}')">
            <div class="topic-number">📌 ${topic.number}</div>
            <div class="topic-preview">${topic.french}</div>
            ${marks ? '<div class="topic-marks">' + marks + '</div>' : ''}
        </div>
        `;
    });

    topics.forEach(topic => {
        const count = getPracticeCount(topic.number);
        const marks = count > 0 ? '<span class="topic-marked">✅</span><span class="topic-count-label">练习' + count + '次</span>' : '';
        html += `
        <div class="topic-card" onclick="startTask2Exam('${topic.number}')">
            <div class="topic-number">${marks ? marks : topic.number}</div>
            <div class="topic-preview">${topic.french}</div>
        </div>
        `;
    });

    list.innerHTML = html;

    showSection('task2-topics');
}

// ==================== Tâche 2 考试流程 ====================
function startTask2Exam(topicNumber) {
    console.log('开始Tâche 2考试，题目:', topicNumber);

    currentTopic = tache2Data.find(t => t.number === topicNumber);
    if (!currentTopic) {
        const customs = JSON.parse(localStorage.getItem('customQuestions_T2') || '[]');
        currentTopic = customs.find(t => t.number === topicNumber);
        if (currentTopic) isCustomQuestion = true;
    }
    if (!currentTopic) {
        alert('题目不存在');
        return;
    }

    console.log('题目内容:', currentTopic.french.substring(0, 50));

    // 重置计时器
    currentTime = 0;
    document.getElementById('exam-timer').textContent = '00:00';

    document.getElementById('exam-title').textContent = `Tâche 2 - ${topicNumber}`;
    document.getElementById('french-text').textContent = currentTopic.french;
    document.getElementById('chinese-text').textContent = currentTopic.chinese;
    document.getElementById('chinese-text').style.display = 'none';
    document.getElementById('answer-text').value = '';
    document.getElementById('record-status').textContent = '点击"播放题目"开始';

    // 重置状态
    currentPhase = 'playing';

    // 确保按钮正确显示
    const playBtn = document.getElementById('play-btn');
    const startBtn = document.getElementById('start-btn');
    const answerBtn = document.getElementById('answer-btn');
    const submitBtn = document.getElementById('submit-btn');

    playBtn.classList.remove('hidden');
    startBtn.classList.add('hidden');
    answerBtn.classList.add('hidden');
    submitBtn.classList.add('hidden');
    document.getElementById('show-translation-btn').classList.remove('hidden');

    console.log('按钮状态 - play:', !playBtn.classList.contains('hidden'));

    updatePhaseIndicator();
    showSection('task2-exam');

    console.log('考试界面已显示');
}

function playQuestion() {
    console.log('点击播放按钮');
    const text = currentTopic.french;
    document.getElementById('record-status').textContent = '🔊 正在播放题目...';

    speak(text, () => {
        console.log('播放完成，显示开始按钮');
        document.getElementById('start-btn').classList.remove('hidden');
        document.getElementById('record-status').textContent = '播放完成，点击"开始准备"';
    });
}

function speak(text, callback) {
    console.log('尝试播放语音:', text.substring(0, 50) + '...');

    if ('speechSynthesis' in window) {
        // 先停止当前播放
        speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'fr-FR';
        utterance.rate = 0.8; // 稍微放慢一点，更清晰
        utterance.pitch = 1;
        utterance.volume = 1;

        // 尝试找更好的法语语音 - 优先选择特定供应商
        const voices = speechSynthesis.getVoices();

        // 优先选择顺序：Google > Microsoft > Apple > 其他
        // 这些语音通常更标准更好听
        let frenchVoice = null;

        // 尝试找Google法语语音
        frenchVoice = voices.find(v => v.name.includes('Google') && v.lang.includes('fr'));

        // 尝试找Microsoft法语语音
        if (!frenchVoice) {
            frenchVoice = voices.find(v => v.name.includes('Microsoft') && v.lang.includes('fr'));
        }

        // 尝试找标准法语语音 (fr-FR)
        if (!frenchVoice) {
            frenchVoice = voices.find(v => v.lang === 'fr-FR');
        }

        // 任何包含法语的语言
        if (!frenchVoice) {
            frenchVoice = voices.find(v => v.lang.includes('fr'));
        }

        if (frenchVoice) {
            utterance.voice = frenchVoice;
            console.log('使用语音:', frenchVoice.name, '语言:', frenchVoice.lang);
        } else {
            console.log('未找到法语语音，使用默认');
        }

        utterance.onstart = () => {
            console.log('语音开始播放');
            document.getElementById('record-status').textContent = '🔊 语音播放中...';
        };

        utterance.onend = () => {
            console.log('语音播放完成');
            document.getElementById('record-status').textContent = '语音播放完成';
            if (callback) callback();
        };

        utterance.onerror = (e) => {
            console.error('语音播放错误:', e);
            document.getElementById('record-status').textContent = '语音播放出错';
            if (callback) callback();
        };

        speechSynthesis.speak(utterance);
    } else {
        console.error('浏览器不支持语音合成');
        alert('浏览器不支持语音合成');
        if (callback) callback();
    }
}

// 预加载语音
if ('speechSynthesis' in window) {
    // 先获取一次语音列表
    let voices = speechSynthesis.getVoices();
    if (voices.length === 0) {
        // 有些浏览器需要等待 voiceschanged 事件
        speechSynthesis.addEventListener('voiceschanged', () => {
            voices = speechSynthesis.getVoices();
            console.log('语音列表已加载，共', voices.length, '个');
            // 显示可用的法语语音
            const frenchVoices = voices.filter(v => v.lang.includes('fr'));
            console.log('法语语音:', frenchVoices.map(v => v.name));
        });
    } else {
        console.log('语音列表已加载，共', voices.length, '个');
        const frenchVoices = voices.filter(v => v.lang.includes('fr'));
        console.log('法语语音:', frenchVoices.map(v => v.name));
    }
}

function startPreparation() {
    console.log('开始准备阶段，计时器设置为120秒');
    currentPhase = 'preparing';
    currentTime = 120; // 2分钟 = 120秒

    // 先显示倒计时
    updateTimerDisplay();
    document.getElementById('record-status').textContent = '⏳ 准备中... 2分钟';

    updatePhaseIndicator();

    document.getElementById('start-btn').classList.add('hidden');
    document.getElementById('answer-btn').classList.remove('hidden');

    console.log('启动计时器');
    startTimer(() => {
        // 准备时间结束
        console.log('准备时间到');
        document.getElementById('record-status').textContent = '⏰ 准备时间结束！请开始答题';
        alert('⏰ 准备时间结束！请开始答题');
    });
}

function startAnswering() {
    console.log('开始答题阶段，计时器设置为150秒');
    currentPhase = 'answering';
    currentTime = 150; // 2.5分钟 = 150秒

    updateTimerDisplay();
    document.getElementById('record-status').textContent = '🎤 答题中... 2.5分钟';

    updatePhaseIndicator();

    document.getElementById('answer-btn').classList.add('hidden');
    document.getElementById('submit-btn').classList.remove('hidden');

    startRecording();
    startTimer(() => {
        // 答题时间结束
        console.log('答题时间到');
        stopRecording();
        document.getElementById('record-status').textContent = '⏰ 答题时间结束！';
        alert('⏰ 答题时间结束！');
    });
}

function submitAnswer() {
    stopTimer();
    stopRecording();

    const answer = document.getElementById('answer-text').value;
    if (!answer.trim()) {
        alert('请至少说一些内容');
        document.getElementById('submit-btn').classList.remove('hidden');
        return;
    }

    // 直接显示结果，不需要AI分析
    if (!isCustomQuestion) {
        recordPractice(currentTopic.number);
    }
    showUserAnswer();
}

function showTask2Translation() {
    const el = document.getElementById('chinese-text');
    if (el.style.display === 'none') {
        el.style.display = 'block';
    } else {
        el.style.display = 'none';
    }
}

// ==================== Tâche 3 功能 ====================
function showTask3Menu() {
    currentTask = 't3';
    showTask3Categories();
}

function showTask3CustomInput() {
    currentTask = 't3';
    currentCategory = null;
    currentTopic = null;
    document.getElementById('task3-custom-text').value = '';
    showSection('task3-custom-input');
}

function startTask3CustomExam() {
    const text = document.getElementById('task3-custom-text').value.trim();
    if (!text) {
        alert('请先粘贴法语题目');
        return;
    }
    currentTopic = { french: text, chinese: '', number: '自定义' };
    isCustomQuestion = true;
    document.getElementById('task3-timer').textContent = '00:00';
    document.getElementById('task3-answer-text').value = '';
    document.getElementById('task3-french-text').textContent = currentTopic.french;
    document.getElementById('task3-chinese-text').textContent = '';
    document.getElementById('task3-french-text').style.display = 'none';
    document.getElementById('task3-chinese-text').style.display = 'none';
    document.querySelector('#task3-exam .question-display').style.display = 'none';
    currentPhase = 'playing';
    updateTask3PhaseIndicator();
    const playBtn = document.getElementById('task3-play-btn');
    playBtn.classList.remove('hidden');
    playBtn.textContent = '🔊 播放题目';
    document.getElementById('task3-answer-btn').classList.add('hidden');
    document.getElementById('task3-submit-btn').classList.add('hidden');
    document.getElementById('task3-show-question-btn').classList.remove('hidden');
    document.getElementById('task3-show-translation-btn').classList.add('hidden');
    showSection('task3-exam');
}

// Tâche 3 五大分类
const tache3Categories = [
    { id: 'S1', name: '科技/互联网/社交网络 (Technologie)', keywords: ['internet', 'téléphone', 'technologie', 'réseau', 'social', 'web', 'téléphone portable'] },
    { id: 'S2', name: '家庭/教育/儿童 (Famille)', keywords: ['enfant', 'famille', 'éducation', 'parent', 'école', 'études', 'élève'] },
    { id: 'S3', name: '社会/工作/移民 (Société)', keywords: ['travail', 'immigrer', 'société', 'pays', 'étranger', 'carrière', 'embauche', 'emploi', 'argent', 'salaire'] },
    { id: 'S4', name: '文化/休闲/旅游 (Culture)', keywords: ['voyage', 'tourisme', 'culture', 'art', 'musée', 'loisir', 'lecture', 'film', 'musique'] },
    { id: 'S5', name: '环境/现代社会 (Environnement)', keywords: ['environnement', 'écologie', 'pollution', 'protection', 'climat', 'animal', 'développement durable', 'nature'] },
    { id: 'random', name: '随机题目 (Aléatoire)', keywords: [] }
];

// Tâche 3 分类显示
function showTask3Categories() {
    const grid = document.getElementById('category-grid');

    grid.innerHTML = tache3Categories.map(cat => {
        let count = 0;
        if (cat.id === 'random') {
            count = tache3Data.length;
        } else {
            count = tache3Data.filter(t => {
                const text = t.french.toLowerCase();
                return cat.keywords.some(kw => text.includes(kw));
            }).length;
        }

        return `
        <div class="category-card" onclick="selectTask3Category('${cat.id}', '${cat.name}')">
            <h3>${cat.name}</h3>
            <span class="topic-count">${count} 道题目</span>
        </div>
    `;
    }).join('');

    document.getElementById('category-title').textContent = 'Tâche 3 - 选择主题';

    grid.innerHTML = `
        <div class="category-card" onclick="showTask3CustomInput()" style="border:2px dashed #8e44ad;">
            <h3>✏️ 自定义题目</h3>
            <span class="topic-count">粘贴法语题目练习</span>
        </div>
    ` + grid.innerHTML;

    showSection('task2-categories');
}

// Tâche 3 分类选择
function selectTask3Category(categoryId, categoryName) {
    currentTask = 't3';

    let topics;
    if (categoryId === 'random') {
        // 随机选择 - 显示所有题目
        topics = [...tache3Data];
    } else {
        // 按关键词过滤
        const cat = tache3Categories.find(c => c.id === categoryId);
        if (cat) {
            topics = tache3Data.filter(t => {
                const text = t.french.toLowerCase();
                return cat.keywords.some(kw => text.includes(kw));
            });

            if (topics.length === 0) {
                topics = [...tache3Data];
            }
        } else {
            topics = [...tache3Data];
        }
    }

    currentCategory = categoryId;

    // 显示题目列表
    document.getElementById('category-title').textContent = categoryName;

    const list = document.getElementById('topic-list');

    let html = '';

    const customQuestions = JSON.parse(localStorage.getItem('customQuestions_T3') || '[]');
    const filteredCustom = customQuestions.filter(q => q.category === categoryId);
    filteredCustom.forEach(topic => {
        const count = getPracticeCount(topic.number);
        const marks = count > 0 ? '<span class="topic-marked">✅</span><span class="topic-count-label">练习' + count + '次</span>' : '';
        html += `
        <div class="topic-card topic-card-custom" onclick="startTask3Exam('${topic.number}')">
            <div class="topic-number">📌 ${topic.number}</div>
            <div class="topic-preview">${topic.french}</div>
            ${marks ? '<div class="topic-marks">' + marks + '</div>' : ''}
        </div>
        `;
    });

    topics.forEach(topic => {
        const count = getPracticeCount(topic.number);
        const marks = count > 0 ? '<span class="topic-marked">✅</span><span class="topic-count-label">练习' + count + '次</span>' : '';
        html += `
        <div class="topic-card" onclick="startTask3Exam('${topic.number}')">
            <div class="topic-number">${marks ? marks : topic.number}</div>
            <div class="topic-preview">${topic.french}</div>
        </div>
        `;
    });

    list.innerHTML = html;

    showSection('task2-topics');
}

// Tâche 3 开始考试
function startTask3Exam(topicNumber) {
    currentTopic = tache3Data.find(t => t.number === topicNumber);
    if (!currentTopic) {
        const customs = JSON.parse(localStorage.getItem('customQuestions_T3') || '[]');
        currentTopic = customs.find(t => t.number === topicNumber);
        if (currentTopic) isCustomQuestion = true;
    }
    if (!currentTopic) {
        alert('题目不存在');
        return;
    }

    document.getElementById('task3-timer').textContent = '00:00';
    document.getElementById('task3-answer-text').value = '';

    document.getElementById('task3-french-text').textContent = currentTopic.french;
    document.getElementById('task3-chinese-text').textContent = currentTopic.chinese;
    document.getElementById('task3-french-text').style.display = 'none';
    document.getElementById('task3-chinese-text').style.display = 'none';
    document.querySelector('#task3-exam .question-display').style.display = 'none';

    currentPhase = 'playing';
    updateTask3PhaseIndicator();

    const playBtn = document.getElementById('task3-play-btn');
    playBtn.classList.remove('hidden');
    playBtn.textContent = '🔊 播放题目';
    document.getElementById('task3-answer-btn').classList.add('hidden');
    document.getElementById('task3-submit-btn').classList.add('hidden');
    document.getElementById('task3-show-question-btn').classList.remove('hidden');
    document.getElementById('task3-show-translation-btn').classList.remove('hidden');

    showSection('task3-exam');
}

function playTask3Question() {
    const playBtn = document.getElementById('task3-play-btn');
    playBtn.textContent = '🔊 重新播放...';
    playBtn.disabled = true;

    speak(currentTopic.french, () => {
        playBtn.textContent = '🔊 重新播放';
        playBtn.disabled = false;
        document.getElementById('task3-answer-btn').classList.remove('hidden');
    });
}

function showTask3Question() {
    const container = document.querySelector('#task3-exam .question-display');
    const el = document.getElementById('task3-french-text');
    if (el.style.display === 'none') {
        container.style.display = 'block';
        el.style.display = 'block';
        document.getElementById('task3-show-question-btn').textContent = '📖 隐藏题目';
    } else {
        container.style.display = 'none';
        el.style.display = 'none';
        document.getElementById('task3-show-question-btn').textContent = '📖 查看题目';
    }
}

function showTask3Translation() {
    const el = document.getElementById('task3-chinese-text');
    if (el.style.display === 'none') {
        el.style.display = 'block';
        document.getElementById('task3-show-translation-btn').textContent = '🌐 隐藏翻译';
    } else {
        el.style.display = 'none';
        document.getElementById('task3-show-translation-btn').textContent = '🌐 查看翻译';
    }
}

function startTask3Answering() {
    currentPhase = 'answering';
    currentTime = 270; // 4.5分钟
    updateTask3PhaseIndicator();

    document.getElementById('task3-answer-btn').classList.add('hidden');
    document.getElementById('task3-submit-btn').classList.remove('hidden');

    startRecording();
    startTimer(() => {
        stopRecording();
        alert('⏰ 答题时间结束！');
    });
}

function submitTask3Answer() {
    stopTimer();
    stopRecording();

    const answer = document.getElementById('task3-answer-text').value;
    if (!answer.trim()) {
        alert('请至少说一些内容');
        document.getElementById('task3-submit-btn').classList.remove('hidden');
        return;
    }

    // 直接显示结果，不需要AI分析
    if (!isCustomQuestion) {
        recordPractice(currentTopic.number);
    }
    showUserAnswer();
}

// ==================== 计时器 ====================
function startTimer(onComplete) {
    console.log('计时器启动，初始时间:', currentTime);
    stopTimer();
    updateTimerDisplay();

    timerInterval = setInterval(() => {
        currentTime--;
        updateTimerDisplay();
        console.log('计时器当前:', currentTime);

        if (currentTime <= 0) {
            console.log('计时器结束');
            stopTimer();
            if (onComplete) onComplete();
        }
    }, 1000);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function updateTimerDisplay() {
    const minutes = Math.floor(currentTime / 60);
    const seconds = currentTime % 60;
    const timeStr = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

    if (currentTask === 't2') {
        document.getElementById('exam-timer').textContent = timeStr;
    } else if (currentTask === 't3') {
        document.getElementById('task3-timer').textContent = timeStr;
    } else if (currentTask === 'writing1') {
        document.getElementById('writing1-timer').textContent = timeStr;
    } else if (currentTask === 'writing2') {
        document.getElementById('writing2-timer').textContent = timeStr;
    }
}

// ==================== 阶段指示器 ====================
function updatePhaseIndicator() {
    document.getElementById('phase-playing').classList.remove('current');
    document.getElementById('phase-preparing').classList.remove('current');
    document.getElementById('phase-answering').classList.remove('current');

    if (currentPhase === 'playing') {
        document.getElementById('phase-playing').classList.add('current');
    } else if (currentPhase === 'preparing') {
        document.getElementById('phase-preparing').classList.add('current');
    } else if (currentPhase === 'answering') {
        document.getElementById('phase-answering').classList.add('current');
    }
}

function updateTask3PhaseIndicator() {
    document.getElementById('task3-phase-playing').classList.remove('current');
    document.getElementById('task3-phase-answering').classList.remove('current');

    if (currentPhase === 'playing') {
        document.getElementById('task3-phase-playing').classList.add('current');
    } else if (currentPhase === 'answering') {
        document.getElementById('task3-phase-answering').classList.add('current');
    }
}

// ==================== 语音录制 ====================
function startRecording() {
    if (!recognition) {
        alert('浏览器不支持语音识别');
        return;
    }

    // 重置之前的内容
    finalTranscript = '';
    lastRecognized = '';
    if (currentTask === 't2') {
        document.getElementById('answer-text').value = '';
    } else {
        document.getElementById('task3-answer-text').value = '';
    }

    isRecording = true;
    try {
        recognition.start();
        updateRecordStatus('🎤 录音中... 请开始说话', true);
    } catch (e) {
        console.error('启动语音识别失败:', e);
    }
}

function stopRecording() {
    if (recognition && isRecording) {
        isRecording = false;
        recognition.stop();
        updateRecordStatus('录音已停止', false);
    }
}

function formatTranscript(text) {
    if (!text) return '';
    let formatted = text.trim().replace(/\s+/g, ' ');
    formatted = formatted.replace(/([.?!])\s+/g, '$1\n\n');
    formatted = formatted.replace(/([,;:])\s+/g, '$1\n');
    return formatted;
}

function updateRecordStatus(text, isRecording) {
    if (currentTask === 't2') {
        document.getElementById('record-status').textContent = text;
    } else {
        document.getElementById('task3-record-status').textContent = text;
    }
}

// ==================== 写作功能 ====================
function countFrenchWords(text) {
    if (!text || !text.trim()) return 0;
    return text.trim().split(/\s+/).filter(word => /[a-zA-ZÀ-ÿ]/.test(word)).length;
}

function showWriting1Menu() {
    currentTask = 'writing1';
    currentCategory = null;
    currentTopic = null;
    document.getElementById('writing1-custom-text').value = '';
    showSection('writing1-custom-input');
}

function showWriting2Menu() {
    currentTask = 'writing2';
    currentCategory = null;
    currentTopic = null;
    document.getElementById('writing2-custom-text').value = '';
    showSection('writing2-custom-input');
}

function startWriting1Exam() {
    const text = document.getElementById('writing1-custom-text').value.trim();
    if (!text) {
        alert('请先粘贴法语题目');
        return;
    }
    currentTopic = { french: text, chinese: '', number: '自定义' };
    currentTime = 900;
    document.getElementById('writing1-timer').textContent = '15:00';
    document.getElementById('writing1-question-text').textContent = text;
    document.getElementById('writing1-answer').value = '';
    document.getElementById('writing1-word-count').textContent = '0';
    document.getElementById('writing1-start-btn').classList.remove('hidden');
    document.getElementById('writing1-submit-btn').classList.add('hidden');
    showSection('writing1-exam');
}

function startWriting2Exam() {
    const text = document.getElementById('writing2-custom-text').value.trim();
    if (!text) {
        alert('请先粘贴法语题目');
        return;
    }
    currentTopic = { french: text, chinese: '', number: '自定义' };
    currentTime = 900;
    document.getElementById('writing2-timer').textContent = '15:00';
    document.getElementById('writing2-question-text').textContent = text;
    document.getElementById('writing2-answer').value = '';
    document.getElementById('writing2-word-count').textContent = '0';
    document.getElementById('writing2-start-btn').classList.remove('hidden');
    document.getElementById('writing2-submit-btn').classList.add('hidden');
    showSection('writing2-exam');
}

function startWriting1() {
    document.getElementById('writing1-answer').removeAttribute('readonly');
    document.getElementById('writing1-answer').focus();
    document.getElementById('writing1-start-btn').classList.add('hidden');
    document.getElementById('writing1-submit-btn').classList.remove('hidden');
    document.getElementById('writing1-answer').oninput = updateWriting1WordCount;
    startTimer(() => {
        alert('⏰ 答题时间结束！');
    });
}

function startWriting2() {
    document.getElementById('writing2-answer').removeAttribute('readonly');
    document.getElementById('writing2-answer').focus();
    document.getElementById('writing2-start-btn').classList.add('hidden');
    document.getElementById('writing2-submit-btn').classList.remove('hidden');
    document.getElementById('writing2-answer').oninput = updateWriting2WordCount;
    startTimer(() => {
        alert('⏰ 答题时间结束！');
    });
}

function updateWriting1WordCount() {
    const text = document.getElementById('writing1-answer').value;
    document.getElementById('writing1-word-count').textContent = countFrenchWords(text);
}

function updateWriting2WordCount() {
    const text = document.getElementById('writing2-answer').value;
    document.getElementById('writing2-word-count').textContent = countFrenchWords(text);
}

function submitWriting1() {
    stopTimer();
    const answer = document.getElementById('writing1-answer').value;
    if (!answer.trim()) {
        alert('请至少写一些内容');
        document.getElementById('writing1-submit-btn').classList.remove('hidden');
        return;
    }
    recordPractice(currentTopic.number);
    showUserAnswer();
}

function submitWriting2() {
    stopTimer();
    const answer = document.getElementById('writing2-answer').value;
    if (!answer.trim()) {
        alert('请至少写一些内容');
        document.getElementById('writing2-submit-btn').classList.remove('hidden');
        return;
    }
    recordPractice(currentTopic.number);
    showUserAnswer();
}

// ==================== 练习记录 ====================
function getPracticeKey(topicNumber) {
    const taskType = currentTask === 't2' ? 'T2' :
        currentTask === 't3' ? 'T3' :
        currentTask === 'writing1' ? 'W1' : 'W2';
    return `${taskType}_${topicNumber}`;
}

function getPracticeCount(topicNumber) {
    return parseInt(localStorage.getItem(getPracticeKey(topicNumber)) || '0');
}

function recordPractice(topicNumber) {
    const key = getPracticeKey(topicNumber);
    let count = parseInt(localStorage.getItem(key) || '0');
    count++;
    localStorage.setItem(key, count.toString());
}

function showCustomCategorySelector() {
    const taskCategories = currentTask === 't2' ? [
        { id: 'S1', name: '住房' },
        { id: 'S2_1', name: '工作' },
        { id: 'S2_2', name: '学习' },
        { id: 'S3_1', name: '旅行' },
        { id: 'S3_2', name: '交通' },
        { id: 'S4_1', name: '娱乐' },
        { id: 'S4_2', name: '文化' },
        { id: 'S5_1', name: '聚会' },
        { id: 'S5_2', name: '社交' },
        { id: 'S6_1', name: '帮忙' },
        { id: 'S6_2', name: '托管服务' },
        { id: 'S7_1', name: '志愿' },
        { id: 'S7_2', name: '加拿大社会' },
        { id: 'S8', name: '二手交易' }
    ] : [
        { id: 'S1', name: '科技/互联网' },
        { id: 'S2', name: '家庭/教育' },
        { id: 'S3', name: '社会/工作' },
        { id: 'S4', name: '文化/休闲' },
        { id: 'S5', name: '环境/社会' }
    ];

    const grid = document.getElementById('category-select-grid');
    grid.innerHTML = taskCategories.map(cat => `
        <button class="category-select-btn" onclick="saveCustomQuestion('${cat.id}')">${cat.name}</button>
    `).join('');

    document.getElementById('custom-category-modal').classList.remove('hidden');
}

function saveCustomQuestion(categoryId) {
    document.getElementById('custom-category-modal').classList.add('hidden');

    const now = new Date();
    const dateStr = now.getFullYear() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0');
    const number = `C_${dateStr}${categoryId}`;

    const storageKey = currentTask === 't2' ? 'customQuestions_T2' : 'customQuestions_T3';
    const questions = JSON.parse(localStorage.getItem(storageKey) || '[]');

    const existing = questions.find(q => q.french === currentTopic.french);
    if (existing) {
        existing.category = categoryId;
        existing.number = number;
    } else {
        questions.push({
            number: number,
            french: currentTopic.french,
            chinese: '',
            category: categoryId
        });
    }

    localStorage.setItem(storageKey, JSON.stringify(questions));
    currentTopic.number = number;
    recordPractice(currentTopic.number);

    // 更新结果页面的显示
    const count = getPracticeCount(currentTopic.number);
    document.getElementById('ai-evaluation').innerHTML = `
        <div class="evaluation-item">
            <h4>📋 回答统计</h4>
            <p>回答字数：${(document.getElementById('answer-text').value || document.getElementById('task3-answer-text').value).trim().length} 字</p>
            <p>题目类型：${currentTask === 't2' ? 'Tâche 2 - 描述与互动' : 'Tâche 3 - 表达观点'}</p>
            <p>题目编号：${currentTopic.number}</p>
            <p>练习次数：${count} 次</p>
        </div>
    `;
}

function showCustomCategorySelectorAfterResult() {
    showCustomCategorySelector();
}

function skipCustomCategory() {
    document.getElementById('custom-category-modal').classList.add('hidden');
}

// ==================== AI 分析 ====================
function saveApiKey() {
    const input = document.getElementById('api-key-input').value.trim();
    if (input) {
        apiKey = input;
        localStorage.setItem('tcf_api_key', apiKey);
        document.getElementById('ai-config-modal').classList.add('hidden');

        if (currentTask === 't2') {
            performAiAnalysis();
        } else {
            performTask3AiAnalysis();
        }
    } else {
        alert('请输入API Key');
    }
}

function skipAiAnalysis() {
    document.getElementById('ai-config-modal').classList.add('hidden');
    showResultWithoutAi();
}

async function performAiAnalysis() {
    showLoading(true);

    const question = currentTopic.french;
    const answer = document.getElementById('answer-text').value;

    const prompt = `你是一位TCF Canada法语考试口语评分专家。请分析以下回答：

题目：${question}

考生回答：${answer}

请提供：
1. 列出20个针对这个题目的好问题（这些问题应该能引导考生给出更完整、详细的回答）
2. 评估考生回答的质量（语法、内容、逻辑、流利度等方面）

请用中文回复。`;

    try {
        const result = await callAiApi(prompt);
        showAiResult(question, answer, result);
    } catch (e) {
        console.error('AI分析失败:', e);
        alert('AI分析失败: ' + e.message);
        showResultWithoutAi();
    }

    showLoading(false);
}

async function performTask3AiAnalysis() {
    showLoading(true);

    const question = currentTopic.french;
    const answer = document.getElementById('task3-answer-text').value;

    const prompt = `你是一位TCF Canada法语考试口语评分专家。请分析Tâche 3的口语回答：

题目：${question}

考生回答：${answer}

请提供：
1. 总结考生表达的主要观点
2. 评估回答的质量（语法、内容、逻辑、流利度、观点阐述是否清晰等）
3. 给出改进建议

请用中文回复。`;

    try {
        const result = await callAiApi(prompt);
        showTask3AiResult(question, answer, result);
    } catch (e) {
        console.error('AI分析失败:', e);
        alert('AI分析失败: ' + e.message);
        showResultWithoutAi();
    }

    showLoading(false);
}

async function callAiApi(prompt) {
    // 使用硅基流动API (SiliconFlow)
    const response = await fetch('https://api.siliconflow.cn/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: 'deepseek-ai/DeepSeek-V2-Chat',
            messages: [
                { role: 'system', content: '你是一位专业的法语教师，擅长TCF Canada考试辅导。' },
                { role: 'user', content: prompt }
            ],
            temperature: 0.7,
            max_tokens: 2000
        })
    });

    if (!response.ok) {
        throw new Error(`API调用失败: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0].message.content;
}

function showAiResult(question, answer, analysis) {
    document.getElementById('result-question').textContent = question;
    document.getElementById('result-answer').textContent = answer;

    // 解析AI分析结果
    const parts = analysis.split('\n\n');
    let questionsHtml = '<ul>';
    let evaluationHtml = '';

    let isQuestionPart = true;
    parts.forEach(part => {
        if (part.match(/^\d+[.、]/)) {
            questionsHtml += `<li>${part.replace(/^\d+[.、]\s*/, '')}</li>`;
        } else if (part.toLowerCase().includes('评估') || part.toLowerCase().includes('建议') || part.toLowerCase().includes('优点') || part.toLowerCase().includes('缺点')) {
            evaluationHtml += `<div class="evaluation-item"><p>${part}</p></div>`;
        }
    });
    questionsHtml += '</ul>';

    if (questionsHtml === '<ul></ul>') {
        questionsHtml = '<ul>' + parts.slice(0, 20).map((p, i) => `<li>${p}</li>`).join('') + '</ul>';
    }
    if (!evaluationHtml) {
        evaluationHtml = `<div class="evaluation-item"><p>${parts.slice(20).join('\n\n')}</p></div>`;
    }

    document.getElementById('ai-questions').innerHTML = questionsHtml;
    document.getElementById('ai-evaluation').innerHTML = evaluationHtml;

    showSection('ai-result');
}

function showTask3AiResult(question, answer, analysis) {
    document.getElementById('result-question').textContent = question;
    document.getElementById('result-answer').textContent = answer;

    // Tâche 3 分析结果格式不同
    document.getElementById('ai-questions').innerHTML = '<p style="color: #f39c12;">📊 综合分析</p><ul>' +
        analysis.split('\n').map(line => `<li>${line}</li>`).join('') + '</ul>';
    document.getElementById('ai-evaluation').innerHTML = '<div class="evaluation-item"><p>以上为AI综合评估</p></div>';

    showSection('ai-result');
}

function showUserAnswer() {
    const question = currentTopic.french;
    const questionChinese = currentTopic.chinese || '';
    let answer;
    if (currentTask === 't2') {
        answer = document.getElementById('answer-text').value;
    } else if (currentTask === 't3') {
        answer = document.getElementById('task3-answer-text').value;
    } else if (currentTask === 'writing1') {
        answer = document.getElementById('writing1-answer').value;
    } else {
        answer = document.getElementById('writing2-answer').value;
    }

    // 格式化回答文本
    const formattedAnswer = formatTranscript(answer);
    // 将换行转换为HTML标签
    const answerHtml = formattedAnswer.replace(/\n/g, '<br>');

    const isWriting = currentTask === 'writing1' || currentTask === 'writing2';
    document.getElementById('result-question').innerHTML = `
        <p style="margin-bottom:10px;"><strong>📝 法语题目：</strong></p>
        <p style="margin-bottom:15px;">${question}</p>
        ${questionChinese && !isWriting ? `<p style="color:#f39c12;margin-bottom:10px;"><strong>📚 中文翻译：</strong></p><p>${questionChinese}</p>` : ''}
    `;

    document.getElementById('result-answer').innerHTML = `
        <p style="margin-bottom:10px;"><strong>🎤 你的回答：</strong></p>
        <div style="padding:15px;background:rgba(255,255,255,0.1);border-radius:10px;line-height:2;white-space:pre-wrap;font-size:1rem;">${answerHtml || '（无内容）'}</div>
    `;

    // 显示提示信息
    const saveBtnHtml = isCustomQuestion ? `
        <button class="btn-info" onclick="showCustomCategorySelectorAfterResult()" style="margin-top:10px;">📂 保存到分类</button>
    ` : '';
    document.getElementById('ai-questions').innerHTML = `
        <div style="padding:20px;background:rgba(233,69,96,0.1);border-radius:10px;text-align:center;">
            <p style="color:#e94560;font-size:1.1rem;margin-bottom:10px;">💡 练习完成！</p>
            <p style="color:#ccc;">点击下方"保存到本地"按钮下载练习记录</p>
            ${saveBtnHtml}
        </div>
    `;

    isCustomQuestion = false;

    const count = getPracticeCount(currentTopic.number);
    const taskLabel = currentTask === 't2' ? 'Tâche 2 - 描述与互动' :
        currentTask === 't3' ? 'Tâche 3 - 表达观点' :
        currentTask === 'writing1' ? 'Écrit 1 - 写作练习' :
        'Écrit 2 - 写作练习';
    const wordCount = isWriting ? countFrenchWords(answer) : answer.trim().length;
    document.getElementById('ai-evaluation').innerHTML = `
        <div class="evaluation-item">
            <h4>📋 回答统计</h4>
            <p>${isWriting ? '法语字数：' + wordCount + ' mots' : '回答字数：' + answer.trim().length + ' 字'}</p>
            <p>题目类型：${taskLabel}</p>
            <p>题目编号：${currentTopic.number}</p>
            <p>练习次数：${count} 次</p>
        </div>
    `;

    showSection('ai-result');
}

function downloadAnswer() {
    let taskType, answer;
    if (currentTask === 't2') {
        taskType = 'T2';
        answer = document.getElementById('answer-text').value;
    } else if (currentTask === 't3') {
        taskType = 'T3';
        answer = document.getElementById('task3-answer-text').value;
    } else if (currentTask === 'writing1') {
        taskType = 'W1';
        answer = document.getElementById('writing1-answer').value;
    } else {
        taskType = 'W2';
        answer = document.getElementById('writing2-answer').value;
    }
    const topicNumber = currentTopic.number;
    const question = currentTopic.french;
    const questionChinese = currentTopic.chinese || '';
    const formattedAnswer = formatTranscript(answer);
    const timestamp = new Date().toLocaleString('zh-CN');

    // 获取或创建练习记录
    const key = `${taskType}_${topicNumber}`;
    const count = getPracticeCount(topicNumber);

    let filename;
    if (count === 1) {
        filename = `${key}.txt`;
    } else {
        filename = `${key}_${count}.txt`;
    }

    // 构建文件内容
    const taskLabel = currentTask === 't2' ? 'Tâche 2' :
        currentTask === 't3' ? 'Tâche 3' :
        currentTask === 'writing1' ? 'Écrit 1' : 'Écrit 2';
    const isWriting = currentTask === 'writing1' || currentTask === 'writing2';
    const wordCount = isWriting ? countFrenchWords(answer) : answer.trim().length;
    const content = `TCF Canada 口语练习记录
${'='.repeat(40)}

题目编号：${topicNumber}
题目类型：${taskLabel}
练习次数：第 ${count} 次
练习时间：${timestamp}

${'─'.repeat(40)}
📖 法语题目：
${'─'.repeat(40)}
${question}

${'─'.repeat(40)}
📚 中文翻译：
${'─'.repeat(40)}
${questionChinese}

${'─'.repeat(40)}
🎤 用户回答：
${'─'.repeat(40)}
${formattedAnswer}

${'─'.repeat(40)}
📊 统计信息：
${'─'.repeat(40)}
${isWriting ? '法语字数：' + wordCount + ' mots' : '回答字数：' + wordCount + ' 字'}
`;

    // 创建下载链接
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    // 提示用户保存位置
    alert(`文件已准备好！\n\n文件名：${filename}\n\n请在浏览器下载窗口中选择保存位置：\nD:\\tcf_projet`);
}

function showLoading(show) {
    if (show) {
        document.getElementById('loading').classList.remove('hidden');
    } else {
        document.getElementById('loading').classList.add('hidden');
    }
}