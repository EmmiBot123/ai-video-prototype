const homeScreen = document.getElementById('home-screen');
const loadingScreen = document.getElementById('loading-screen');
const playerScreen = document.getElementById('player-screen');

const generateBtn = document.getElementById('generate-btn');
const topicInput = document.getElementById('topic-input');
const closeBtn = document.getElementById('close-btn');

const bgImg = document.getElementById('background-img');
const captionText = document.getElementById('caption-text');
const progressContainer = document.getElementById('progress-container');

let currentLesson = [];
let currentImages = [];
let currentQuizData = null;
let currentSummary = "";
let currentRelatedTopics = [];
let currentSlideIndex = 0;
let isPlaying = false;
let synth = window.speechSynthesis;
let currentUtterance = null;
let typewriterTimeout = null;
let autoAdvanceTimeout = null;
let imageLoadTimeout = null;
let progressInterval = null;

// Settings State
let userSettings = {
    voiceURI: '',
    speed: 1.0,
    apiKey: '',
    musicEnabled: true,
    language: 'English'
};

// DOM Elements for Settings
const settingsBtn = document.getElementById('settings-btn');
const settingsModal = document.getElementById('settings-modal');
const closeSettingsBtn = document.getElementById('close-settings');
const voiceSelect = document.getElementById('voice-select');
const languageSelect = document.getElementById('language-select');
const speedBtns = document.querySelectorAll('.speed-btn');
const apiKeyInput = document.getElementById('api-key-input');
const musicToggle = document.getElementById('music-toggle');
const bgMusic = document.getElementById('bg-music');
const voiceAvatar = document.getElementById('voice-avatar');

if (bgMusic) bgMusic.volume = 0.2; // Set low volume for ambient feel

function loadSettings() {
    const saved = localStorage.getItem('ai_reels_settings');
    if (saved) {
        userSettings = JSON.parse(saved);
        // Apply speed class to UI
        speedBtns.forEach(btn => {
            btn.classList.toggle('active', parseFloat(btn.dataset.speed) === userSettings.speed);
        });
        // Set API key input
        if (apiKeyInput) apiKeyInput.value = userSettings.apiKey || '';
        // Set Music toggle
        if (musicToggle) musicToggle.checked = userSettings.musicEnabled !== false;
        // Set Language
        if (languageSelect) languageSelect.value = userSettings.language || 'English';
    }
}

function saveSettings() {
    localStorage.setItem('ai_reels_settings', JSON.stringify(userSettings));
}

// Populate voices
function populateVoices() {
    const voices = synth.getVoices();
    voiceSelect.innerHTML = '<option value="">Default System Voice</option>';

    // Sort voices by language then name
    voices.sort((a, b) => a.lang.localeCompare(b.lang));

    voices.forEach(voice => {
        const option = document.createElement('option');
        option.value = voice.voiceURI;
        option.textContent = `${voice.name} (${voice.lang})`;
        if (voice.voiceURI === userSettings.voiceURI) {
            option.selected = true;
        }
        voiceSelect.appendChild(option);
    });
}

// Voices are loaded asynchronously
if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = () => {
        populateVoices();
        console.log("Voices loaded.");
    };
}

// Initial settings load
loadSettings();
populateVoices();

// Settings Event Listeners
settingsBtn.onclick = () => settingsModal.classList.add('active');
closeSettingsBtn.onclick = () => settingsModal.classList.remove('active');
window.onclick = (e) => {
    if (e.target === settingsModal) settingsModal.classList.remove('active');
};

voiceSelect.onchange = () => {
    userSettings.voiceURI = voiceSelect.value;
    saveSettings();
};

speedBtns.forEach(btn => {
    btn.onclick = () => {
        userSettings.speed = parseFloat(btn.dataset.speed);
        speedBtns.forEach(b => b.classList.toggle('active', b === btn));
        saveSettings();
    };
});

if (apiKeyInput) {
    apiKeyInput.onchange = () => {
        userSettings.apiKey = apiKeyInput.value.trim();
        saveSettings();
    };
}

if (musicToggle) {
    musicToggle.onchange = () => {
        userSettings.musicEnabled = musicToggle.checked;
        saveSettings();
    };
}

if (languageSelect) {
    languageSelect.onchange = () => {
        userSettings.language = languageSelect.value;
        saveSettings();
        // Clear voice preference when language changes to allow auto-selection
        userSettings.voiceURI = '';
        populateVoices();
    };
}

// Pool of interesting facts organized by category
const factPool = {
    'photosynthesis': [
        "Plants actually 'breathe' through tiny mouths on their leaves called stomata.",
        "A single mature oak tree can consume over 50 gallons of water in a day.",
        "Algae in the ocean produce more than half of the world's oxygen!",
        "Chlorophyll absorbs red and blue light, but reflects green light, which is why leaves look green.",
        "Some plants, like the Venus Flytrap, get their nutrients from bugs, but still use photosynthesis for energy!"
    ],
    'space': [
        "A day on Venus is longer than a year on Venus.",
        "Neutron stars can spin at a rate of 600 rotations per second.",
        "There's a giant cloud of alcohol in the center of our Milky Way.",
        "If you fell into a black hole, you would undergo a process called 'spaghettification'.",
        "Space is completely silent because there is no air or atmosphere for sound to travel through."
    ],
    'history': [
        "Cleopatra lived closer in time to the Moon landing than to the building of the Great Pyramid.",
        "The Roman Empire at its height spanned across 5 million square kilometers.",
        "Oxford University is actually older than the Aztec Empire.",
        "Woolly mammoths were still alive when the Egyptians were building the pyramids.",
        "The shortest war in history lasted only 38 minutes between Britain and Zanzibar."
    ],
    'science': [
        "There are more trees on Earth than stars in the Milky Way galaxy.",
        "Water can boil and freeze at the exact same time; this is called the 'triple point'.",
        "A cloud can weigh over a million pounds.",
        "Humans share 50% of their DNA with bananas.",
        "Stomach acid is strong enough to dissolve stainless steel."
    ]
};

let sideFactsInterval = null;

function setupSideFacts() {
    const leftContainer = document.getElementById('left-facts-container');
    const rightContainer = document.getElementById('right-facts-container');
    if (!leftContainer || !rightContainer) return;

    // Combine all facts into one flat array with their topics
    let allFacts = [];
    for (let category in factPool) {
        factPool[category].forEach(fact => {
            allFacts.push({ category, fact });
        });
    }

    // Shuffle array
    allFacts.sort(() => Math.random() - 0.5);

    function renderFacts() {
        leftContainer.innerHTML = '';
        rightContainer.innerHTML = '';

        // Show 6 facts total for a denser, cooler look (3 on each side)
        const currentBatch = allFacts.slice(0, 6);
        const icons = {
            'photosynthesis': '🧪',
            'science': '🧬',
            'black hole': '🔭',
            'space': '🪐',
            'history': '🏛️'
        };

        currentBatch.forEach((item, index) => {
            const card = document.createElement('div');
            card.className = 'side-fact-card';

            // Random properties for "Cool" scattered design on a Flex base
            const rotation = (Math.random() * 10 - 5).toFixed(1); // -5 to +5 deg
            const scale = (0.95 + Math.random() * 0.15).toFixed(2);

            // Horizontal offset (translateX) within the flex panel
            const offsetX = (Math.random() * 40 - 20).toFixed(0); // -20px to +20px jitter

            // Animation variables
            const floatDuration = (8 + Math.random() * 4).toFixed(1);
            const floatX = (Math.random() * 8 - 4).toFixed(0);
            const floatY = (Math.random() * 12 - 6).toFixed(0);

            card.style.setProperty('--base-rotation', `${rotation}deg`);
            card.style.setProperty('--offset-x', `${offsetX}px`);
            card.style.setProperty('--float-duration', `${floatDuration}s`);
            card.style.setProperty('--float-x', `${floatX}px`);
            card.style.setProperty('--float-y', `${floatY}px`);

            // Apply scale and rotation as base transform
            card.style.transform = `translate(${offsetX}px, 0) rotate(${rotation}deg) scale(${scale})`;
            card.style.zIndex = Math.floor(scale * 10);

            card.onclick = () => {
                topicInput.value = item.category;
                startSequence();
            };

            const icon = icons[item.category] || '💡';
            card.innerHTML = `
                <h4>${icon} Did You Know?</h4>
                <p>${item.fact}</p>
            `;

            // Split 3 left, 3 right
            if (index < 3) {
                leftContainer.appendChild(card);
            } else {
                rightContainer.appendChild(card);
            }

            // Animate in with delay
            setTimeout(() => {
                card.classList.add('visible');
                card.classList.add('floating');
            }, 100 * index);
        });

        // Rotate the array for the next batch
        for (let i = 0; i < 6; i++) allFacts.push(allFacts.shift());
    }

    renderFacts();

    clearInterval(sideFactsInterval);
    sideFactsInterval = setInterval(() => {
        renderFacts();
    }, 8000); // Swap facts every 8 seconds on the sides
}

// Initialize facts on load
setupSideFacts();

// Mock AI Logic to generate a lesson sequence (Extended for ~3 minutes)
function generateMockLesson(topic) {
    const t = topic.trim().toLowerCase();

    // Extended lesson: ~3 minutes requires roughly 12-15 slides with TTS
    if (t.includes('photosynthesis')) {
        return [
            { text: "Have you ever wondered how the massive trees in a forest get their food? They don't eat soil.", keyword: "forest-trees" },
            { text: "Instead, they rely on a process called photosynthesis, one of the most important chemical reactions on Earth.", keyword: "green-leaves" },
            { text: "It all starts with sunlight. Plants capture solar energy using a special green pigment called chlorophyll.", keyword: "sun-shining" },
            { text: "Chlorophyll is what makes leaves green. It acts like a tiny solar panel, trapping the energy from the sun.", keyword: "leaf-close" },
            { text: "But sunlight isn't enough. The plant also needs water from the ground, drawn up by its roots.", keyword: "roots-soil" },
            { text: "And it needs carbon dioxide, a gas from the air that it breathes in through microscopic pores in its leaves.", keyword: "air" },
            { text: "Inside the leaf, sunlight powers a chemical factory, combining the water and carbon dioxide.", keyword: "chemistry" },
            { text: "This incredible reaction produces glucose, a type of sugar that the plant uses for energy to grow.", keyword: "plant-sprout" },
            { text: "But there's an amazing byproduct to this reaction. The plant doesn't need all the atoms it collected.", keyword: "atom" },
            { text: "So, it releases the leftover oxygen back into the air. The very same oxygen that animals and humans need to survive.", keyword: "oxygen-bubbles" },
            { text: "Without photosynthesis, Earth would have no oxygen in its atmosphere, and life as we know it couldn't exist.", keyword: "earth-space" },
            { text: "So next time you take a deep breath, make sure to thank a plant for providing your oxygen!", keyword: "nature" }
        ];
    } else if (t.includes('black hole') || t.includes('space')) {
        return [
            { text: "Imagine an object in space so incredibly dense that absolutely nothing can escape its pull.", keyword: "galaxy" },
            { text: "Not even light, the fastest thing in the universe, can break free. That is a black hole.", keyword: "space-dark" },
            { text: "Black holes are usually born when massive stars run out of fuel and die in a magnificent explosion.", keyword: "supernova" },
            { text: "This explosion, called a supernova, blasts the outer layers of the star away.", keyword: "nebula" },
            { text: "But the core of the star collapses inward, crushing itself smaller and smaller under its own gravity.", keyword: "star-core" },
            { text: "Eventually, it becomes a 'singularity'—a point in space where density is infinite and the laws of physics break down.", keyword: "singularity" },
            { text: "Surrounding the singularity is the 'event horizon', the point of no return. Once you cross it, you can never come back.", keyword: "event-horizon" },
            { text: "What would happen if you fell in? You would undergo a terrifying process scientists call 'spaghettification'.", keyword: "spaghetti" },
            { text: "The gravity would be so much stronger at your feet than your head that you would be stretched out like a noodle.", keyword: "stretching" },
            { text: "Despite their scary reputation, black holes don't roam around 'eating' everything. They act just like any other object with mass.", keyword: "orbit" },
            { text: "In fact, there is a supermassive black hole at the center of our very own Milky Way galaxy right now.", keyword: "milky-way" },
            { text: "They remain some of the biggest mysteries in science, challenging everything we know about the universe.", keyword: "science" }
        ];
    }

    // Generic fallback for any other topic without repeating text
    return [
        { text: `Let's dive into the fascinating world of ${topic}.`, keyword: "intro" },
        { text: `This subject has fundamentally changed how we understand history and the world around us.`, keyword: "history" },
        { text: `When we look back, the origins of ${topic} are filled with incredible stories and monumental events.`, keyword: "origins" },
        { text: `Experts and historians have dedicated their entire lives to studying its impact.`, keyword: "experts" },
        { text: `One of the most interesting aspects is how it influenced the daily lives of ordinary people.`, keyword: "daily-life" },
        { text: `It wasn't just about big events; it was about the culture, the art, and the architecture that survived.`, keyword: "culture" },
        { text: `Even centuries later, we can still see the echoes of ${topic} in our modern society.`, keyword: "modern" },
        { text: `From the laws we follow to the buildings we design, its legacy is absolutely everywhere.`, keyword: "legacy" },
        { text: `Of course, there are still many mysteries and debates surrounding exactly what happened.`, keyword: "mystery" },
        { text: `New discoveries are being made every single year as archaeologists dig deeper.`, keyword: "discovery" },
        { text: `Studying ${topic} isn't just about memorizing facts; it's about understanding the human journey.`, keyword: "journey" },
        { text: `So keep exploring, keep asking questions, and never stop learning about our incredible past.`, keyword: "explore" }
    ];
}

// Start Generation flow
generateBtn.addEventListener('click', startSequence);
topicInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') startSequence();
});

function switchScreen(screen) {
    homeScreen.classList.remove('active');
    loadingScreen.classList.remove('active');
    playerScreen.classList.remove('active');
    if (typeof quizScreen !== 'undefined') quizScreen.classList.remove('active');
    screen.classList.add('active');
}

// Real AI Integration with Gemini
async function fetchAILesson(topic) {
    if (!userSettings.apiKey) {
        console.warn("No API Key provided. Falling back to mock data.");
        return { slides: generateMockLesson(topic), quiz: null };
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${userSettings.apiKey}`;

    const prompt = `LANGUAGE: ${userSettings.language}
    TOPIC: ${topic}

    SYSTEM INSTRUCTION: 
    - Generate a video reel script about the TOPIC.
    - EVERY SINGLE WORD of the user-visible text (slides, quiz, summary, relatedTopics) MUST be in ${userSettings.language}.
    - If the language is Hindi, use Hindi Devanagari script.
    - DO NOT use English words or characters unless they are proper nouns that have no ${userSettings.language} equivalent.
    
    JSON STRUCTURE:
    {
      "topic": "Topic in ${userSettings.language}",
      "slides": [
        {"text": "Educational narrative in ${userSettings.language} (max 150 chars)", "imageQuery": "English keywords for image search"}
      ],
      "quiz": [
        {"question": "Question in ${userSettings.language}", "options": ["Option1", "Option2", "Option3", "Option4"], "correctIndex": 0}
      ],
      "summary": "2-3 sentence recap in ${userSettings.language}",
      "relatedTopics": ["Topic1", "Topic2", "Topic3"]
    }

    Return ONLY the raw JSON object.`;

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: { responseMimeType: "application/json" }
            })
        });

        if (!response.ok) throw new Error("API call failed");

        const data = await response.json();
        let content = data.candidates[0].content.parts[0].text;

        // Clean up markdown if present
        content = content.replace(/```json/g, '').replace(/```/g, '').trim();

        const result = JSON.parse(content);
        // If the API returns an array directly (e.g., older mock structure), wrap it
        if (Array.isArray(result)) return { slides: result, quiz: null, summary: "", relatedTopics: [] };
        return result;
    } catch (err) {
        console.error("AI Generation Error:", err);
        return {
            slides: generateMockLesson(topic),
            quiz: null,
            summary: "",
            relatedTopics: []
        };
    }
}

// Removed duplicate declarations of currentQuizData and currentSummary

async function startSequence() {
    let topic = topicInput.value.trim();
    if (!topic) topic = "Surprise Me";

    // 1. Show Loading Screen
    switchScreen(loadingScreen);
    const langMsg = userSettings.language !== 'English' ? ` in ${userSettings.language}` : '';
    document.getElementById('loading-text').innerText = `Generating AI Script${langMsg}...`;

    // AI Generation
    try {
        const aiResponse = await fetchAILesson(topic);
        currentLesson = aiResponse.slides || [];
        currentQuizData = aiResponse.quiz || null;
        currentSummary = aiResponse.summary || "";
        currentRelatedTopics = aiResponse.relatedTopics || [];
    } catch (e) {
        console.error("Failed to fetch AI lesson, using mock data:", e);
        currentLesson = generateMockLesson(topic);
        currentQuizData = null;
        currentSummary = `Here's a quick recap of ${topic}...`;
        currentRelatedTopics = ["Universe", "Life on Earth", "Future Tech"];
    }

    document.getElementById('loading-text').innerText = "Finding visual materials...";

    // Pre-fetch a gallery of relevant images from Wikipedia based on the main topic
    currentImages = [];
    try {
        const searchQuery = encodeURIComponent(topic !== "Surprise Me" ? topic : "Nature");
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${searchQuery}&gsrlimit=15&prop=pageimages&format=json&piprop=original&origin=*`;
        const res = await fetch(wikiUrl);
        const data = await res.json();

        if (data.query && data.query.pages) {
            const pages = Object.values(data.query.pages);
            pages.forEach(p => {
                if (p.original && p.original.source) {
                    currentImages.push(p.original.source);
                }
            });
        }
    } catch (e) {
        console.error("Wikipedia search failed", e);
    }

    document.getElementById('loading-text').innerText = "Synthesizing lesson...";
    await new Promise(r => setTimeout(r, 600)); // Minimum loading screen feels

    // 2. Prepare Player
    setupPlayer();

    // 3. Start Player
    switchScreen(playerScreen);

    // Play Music if enabled
    if (userSettings.musicEnabled && bgMusic) {
        bgMusic.currentTime = 0;
        bgMusic.play().catch(e => console.warn("Music play blocked by browser", e));
    }

    // Set Theme Particles
    setTheme(topicInput.value || "science");

    playSlide(0);
}

function setTheme(topic) {
    const container = document.getElementById('particles-container');
    if (!container) return;

    container.innerHTML = '';
    playerScreen.className = 'screen active'; // Reset classes

    const lowerTopic = topic.toLowerCase();
    let themeClass = 'science-theme'; // Default

    if (lowerTopic.includes('space') || lowerTopic.includes('black hole') || lowerTopic.includes('star') || lowerTopic.includes('galaxy')) {
        themeClass = 'space-theme';
    } else if (lowerTopic.includes('nature') || lowerTopic.includes('plant') || lowerTopic.includes('leaf') || lowerTopic.includes('forest') || lowerTopic.includes('biology')) {
        themeClass = 'nature-theme';
    }

    playerScreen.classList.add(themeClass);
    createParticles(container);
}

function createParticles(container) {
    const count = 20;
    for (let i = 0; i < count; i++) {
        const p = document.createElement('div');
        p.className = 'particle';

        const size = Math.random() * 5 + 2;
        const left = Math.random() * 100;
        const duration = Math.random() * 10 + 5;
        const delay = Math.random() * 5;
        const drift = (Math.random() * 40 - 20); // -20 to 20px horizontal drift

        p.style.left = `${left}%`;
        p.style.setProperty('--duration', `${duration}s`);
        p.style.setProperty('--drift', `${drift}px`);
        p.style.animationDelay = `${delay}s`;

        container.appendChild(p);
    }
}

function setupPlayer() {
    currentSlideIndex = 0;
    isPlaying = true;

    // Clear and create progress bars
    progressContainer.innerHTML = '';
    currentLesson.forEach((_, i) => {
        const seg = document.createElement('div');
        seg.className = 'progress-segment';
        seg.innerHTML = `<div class="progress-fill" id="prog-${i}"></div>`;
        progressContainer.appendChild(seg);
    });
}

function playSlide(index) {
    if (index >= currentLesson.length) {
        // Finished
        showQuiz();
        return;
    }

    // Cancel any previous slide's pending auto-advances
    clearTimeout(autoAdvanceTimeout);
    clearTimeout(typewriterTimeout);
    clearTimeout(imageLoadTimeout);

    currentSlideIndex = index;
    const slide = currentLesson[index];

    // Reset progress bars so they reflect skipping back or forward correctly
    for (let i = 0; i < currentLesson.length; i++) {
        const fill = document.getElementById(`prog-${i}`);
        if (!fill) continue;
        if (i < index) {
            fill.style.width = '100%'; // Past slides fully filled
        } else if (i > index) {
            fill.style.width = '0%';   // Future slides empty
        } else {
            fill.style.width = '0%';   // Current slide starts empty
        }
    }

    // Remove previous animation classes
    bgImg.classList.remove('zoom-in', 'zoom-out', 'pan-left');
    const anims = ['zoom-in', 'zoom-out', 'pan-left'];
    const selectedAnim = anims[Math.floor(Math.random() * anims.length)];

    // Use the pre-fetched Wikipedia images, cycling through them.
    // If Wikipedia found no images for the topic at all, fallback to picsum guarantees no black screens.
    let imgUrl = '';
    if (currentImages.length > 0) {
        imgUrl = currentImages[index % currentImages.length];
    } else {
        imgUrl = `https://picsum.photos/800/1200?random=${index}`;
    }

    imageLoadTimeout = setTimeout(() => {
        bgImg.src = imgUrl;
        bgImg.onload = () => {
            bgImg.style.opacity = 1;
            bgImg.classList.add(selectedAnim);
        };
        bgImg.onerror = () => {
            // Ultimate fallback to ensure no black screen
            bgImg.src = 'https://picsum.photos/800/1200?random=' + index;
            bgImg.style.opacity = 1;
        };
    }, 50);

    // Set caption text with typewriter effect
    typeWriter(captionText, slide.text, 30);

    // Play Audio via TTS
    speakText(slide.text, index);
}

function typeWriter(element, text, speed) {
    if (typewriterTimeout) clearTimeout(typewriterTimeout);
    element.innerText = '';
    let i = 0;
    function type() {
        if (i < text.length) {
            element.innerText += text.charAt(i);
            i++;
            typewriterTimeout = setTimeout(type, speed);
        }
    }
    type();
}

function speakText(text, slideIndex) {
    if (synth.speaking) synth.cancel();

    currentUtterance = new SpeechSynthesisUtterance(text);

    // Apply user voice selection or fallback to a good English voice
    let voices = synth.getVoices();
    let selectedVoice = voices.find(v => v.voiceURI === userSettings.voiceURI);

    // If no specific voice saved for this language, try to find a matching one
    if (!selectedVoice) {
        const langMap = {
            'English': 'en',
            'Spanish': 'es',
            'Hindi': 'hi',
            'French': 'fr',
            'German': 'de'
        };
        const langCode = langMap[userSettings.language] || 'en';
        // Look for exact match, then prefix, then general category
        selectedVoice = voices.find(v => v.lang.toLowerCase() === langCode.toLowerCase()) ||
            voices.find(v => v.lang.startsWith(langCode)) ||
            voices.find(v => v.lang.includes(langCode));
    }

    if (selectedVoice) {
        currentUtterance.voice = selectedVoice;
    } else {
        // Fallback: Pick a good English voice if available
        const goodVoice = voices.find(v => v.lang.includes('en-') && (v.name.includes('Google') || v.name.includes('Samantha') || v.name.includes('Natural')));
        if (goodVoice) currentUtterance.voice = goodVoice;
    }

    currentUtterance.rate = userSettings.speed;
    currentUtterance.pitch = 1.1;

    // Handle Progress Bar Animation
    let progress = 0;
    const durationMs = 3000; // estimated duration fallback
    let startTime = Date.now();
    let estimatedDuration = (text.split(' ').length / 2.5) * 1000; // rough ms estimation

    const fill = document.getElementById(`prog-${slideIndex}`);

    clearInterval(progressInterval);
    progressInterval = setInterval(() => {
        if (!isPlaying) return;
        let elapsed = Date.now() - startTime;
        let p = (elapsed / estimatedDuration) * 100;
        if (p > 100) p = 100;
        fill.style.width = `${p}%`;
    }, 50);

    // Show Avatar
    if (voiceAvatar) voiceAvatar.classList.add('active');

    currentUtterance.onend = () => {
        // Hide Avatar
        if (voiceAvatar) voiceAvatar.classList.remove('active');

        clearInterval(progressInterval);
        fill.style.width = `100%`;

        // Wait just a tiny bit before next slide
        // Check if we are still actually on this slide (prevents ghost skips on fast taps)
        autoAdvanceTimeout = setTimeout(() => {
            if (isPlaying && slideIndex === currentSlideIndex) {
                playSlide(slideIndex + 1);
            }
        }, 500);
    };

    currentUtterance.onerror = (e) => {
        console.error("TTS Error:", e);
        // Fallback if TTS fails: just wait 3 seconds and advance
        autoAdvanceTimeout = setTimeout(() => {
            if (isPlaying && slideIndex === currentSlideIndex) {
                playSlide(slideIndex + 1);
            }
        }, 3000);
    };

    synth.speak(currentUtterance);
}

function stopReel() {
    isPlaying = false;
    clearTimeout(autoAdvanceTimeout);
    clearTimeout(typewriterTimeout);
    clearTimeout(imageLoadTimeout);
    if (synth.speaking) synth.cancel();
    clearInterval(progressInterval);

    // Stop Music
    if (bgMusic) {
        bgMusic.pause();
    }
    // Hide Avatar
    if (voiceAvatar) voiceAvatar.classList.remove('active');

    // Clear Particles
    const container = document.getElementById('particles-container');
    if (container) container.innerHTML = '';
}

const quizScreen = document.getElementById('quiz-screen');
const finishQuizBtn = document.getElementById('finish-quiz-btn');
const nextQuizBtn = document.getElementById('next-quiz-btn');
const quizScoreContainer = document.getElementById('quiz-score-container');
const quizScoreText = document.getElementById('quiz-score-text');

let currentQuizQuestions = [];
let currentQuizIndex = 0;
let currentQuizScore = 0;

function showQuiz() {
    stopReel();

    // Hide player, show quiz
    switchScreen(quizScreen);

    quizScoreContainer.style.display = 'none';
    document.getElementById('quiz-question').style.display = 'block';

    const t = topicInput.value.toLowerCase();

    // Use AI generated quiz if available, otherwise fallback to mock
    if (currentQuizData && currentQuizData.length > 0) {
        currentQuizQuestions = currentQuizData;
    } else {
        // Generate questions array based on topic (Mock Fallback)
        currentQuizQuestions = [
            {
                q: "What was the main topic of this lesson?",
                options: [
                    { text: t || "The mock topic", correct: true },
                    { text: "Dinosaur extinction", correct: false },
                    { text: "Quantum computing", correct: false },
                    { text: "Baking a cake", correct: false }
                ]
            }
        ];

        // Some custom mock questions
        if (t.includes('photo')) {
            currentQuizQuestions = [
                {
                    q: "What gas do plants release during photosynthesis?",
                    options: [
                        { text: "Oxygen", correct: true },
                        { text: "Carbon Dioxide", correct: false },
                        { text: "Nitrogen", correct: false },
                        { text: "Helium", correct: false }
                    ]
                },
                {
                    q: "What green pigment captures solar energy?",
                    options: [
                        { text: "Chlorophyll", correct: true },
                        { text: "Melanin", correct: false },
                        { text: "Carotene", correct: false },
                        { text: "Hemoglobin", correct: false }
                    ]
                },
                {
                    q: "What do plants combine with water to produce glucose?",
                    options: [
                        { text: "Carbon Dioxide", correct: true },
                        { text: "Oxygen", correct: false },
                        { text: "Soil", correct: false },
                        { text: "Nitrogen", correct: false }
                    ]
                }
            ];
        } else if (t.includes('space') || t.includes('hole')) {
            currentQuizQuestions = [
                {
                    q: "What is the boundary of a black hole called?",
                    options: [
                        { text: "The Event Horizon", correct: true },
                        { text: "The Singularity", correct: false },
                        { text: "The Corona", correct: false },
                        { text: "The Kuiper Belt", correct: false }
                    ]
                },
                {
                    q: "What happens if you fall into a black hole?",
                    options: [
                        { text: "Spaghettification", correct: true },
                        { text: "Pancaking", correct: false },
                        { text: "Vaporization", correct: false },
                        { text: "Nothing", correct: false }
                    ]
                },
                {
                    q: "What is at the center of a black hole?",
                    options: [
                        { text: "A Singularity", correct: true },
                        { text: "A White Dwarf", correct: false },
                        { text: "A Wormhole", correct: false },
                        { text: "Empty Space", correct: false }
                    ]
                }
            ];
        }
    }

    currentQuizIndex = 0;
    currentQuizScore = 0;
    renderQuizQuestion();
}

function renderQuizQuestion() {
    const questionEl = document.getElementById('quiz-question');
    const optionsGrid = document.getElementById('quiz-options');

    finishQuizBtn.style.display = 'none';
    nextQuizBtn.style.display = 'none';
    optionsGrid.innerHTML = '';
    optionsGrid.classList.remove('answered');

    const currentQ = currentQuizQuestions[currentQuizIndex];
    let options = currentQ.options;

    // Shuffle options
    options.sort(() => Math.random() - 0.5);

    questionEl.innerText = `Q${currentQuizIndex + 1}: ${currentQ.q}`;

    options.forEach(opt => {
        const btn = document.createElement('div');
        btn.className = 'quiz-option';
        btn.innerText = opt.text;

        btn.onclick = () => {
            // Prevent multiple clicks
            if (optionsGrid.classList.contains('answered')) return;
            optionsGrid.classList.add('answered');

            if (opt.correct) {
                btn.classList.add('correct');
                currentQuizScore++;
            } else {
                btn.classList.add('wrong');
                // Highlight the correct one too
                Array.from(optionsGrid.children).forEach(childBtn => {
                    if (options.find(o => o.text === childBtn.innerText && o.correct)) {
                        childBtn.classList.add('correct');
                    }
                });
            }

            // Show next or finish button
            setTimeout(() => {
                if (currentQuizIndex < currentQuizQuestions.length - 1) {
                    nextQuizBtn.style.display = 'inline-block';
                } else {
                    showQuizResults();
                }
            }, 500);
        };

        optionsGrid.appendChild(btn);
    });
}

function showQuizResults() {
    const questionEl = document.getElementById('quiz-question');
    const optionsGrid = document.getElementById('quiz-options');

    questionEl.style.display = 'none';
    optionsGrid.innerHTML = '';
    optionsGrid.classList.remove('answered');

    quizScoreContainer.style.display = 'block';

    let emoji = '🎉';
    if (currentQuizScore === 0) emoji = '😅';
    else if (currentQuizScore === currentQuizQuestions.length) emoji = '🏆';

    quizScoreText.innerText = `You scored ${currentQuizScore} out of ${currentQuizQuestions.length}! ${emoji}`;

    finishQuizBtn.style.display = 'inline-block';
}

nextQuizBtn.addEventListener('click', () => {
    currentQuizIndex++;
    renderQuizQuestion();
});

function returnHome() {
    // Reset to home
    document.getElementById('loading-text').innerText = "Synthesizing lesson...";
    topicInput.value = '';
    document.getElementById('quiz-options').classList.remove('answered');
    quizScreen.classList.remove('active');
    switchScreen(homeScreen);
}

// Summary Modal Elements
const summaryModal = document.getElementById('summary-modal');
const summaryContent = document.getElementById('summary-content');
const relatedTopicsContainer = document.getElementById('related-topics');
const closeSummaryBtn = document.getElementById('close-summary');
const summaryDoneBtn = document.getElementById('summary-done-btn');

function showSummary() {
    if (!currentSummary) {
        returnHome();
        return;
    }
    summaryContent.innerText = currentSummary;

    // Render Related Topics
    relatedTopicsContainer.innerHTML = '';
    currentRelatedTopics.forEach(topic => {
        const btn = document.createElement('button');
        btn.className = 'related-topic-btn';
        btn.innerText = topic;
        btn.onclick = () => {
            summaryModal.classList.remove('active');
            topicInput.value = topic;
            startSequence();
        };
        relatedTopicsContainer.appendChild(btn);
    });

    summaryModal.classList.add('active');
}

closeSummaryBtn.onclick = () => {
    summaryModal.classList.remove('active');
    returnHome();
};

summaryDoneBtn.onclick = () => {
    summaryModal.classList.remove('active');
    returnHome();
};

finishQuizBtn.addEventListener('click', showSummary);
closeBtn.addEventListener('click', () => {
    stopReel();
    returnHome();
});



// Add tap-to-navigate Reels style
playerScreen.addEventListener('click', (e) => {
    // Prevent skipping if clicking the close button
    if (e.target.closest('#close-btn')) return;

    const screenWidth = window.innerWidth;
    const clickX = e.clientX;

    // Left 30% of screen goes backward, Right 70% goes forward
    if (clickX < screenWidth * 0.3) {
        if (currentSlideIndex > 0) {
            playSlide(currentSlideIndex - 1);
        }
    } else {
        // Safe to call +1, playSlide handles end boundary
        playSlide(currentSlideIndex + 1);
    }
});

// Ensure voices are loaded
speechSynthesis.onvoiceschanged = () => {
    // triggers voices load in some browsers
    console.log("Voices loaded.");
};
