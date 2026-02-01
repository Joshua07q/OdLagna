// Utility functions for content analysis without Cloud Natural Language API

// Simple keyword extraction using TF-IDF approach
function extractKeywords(text, maxKeywords = 10) {
    // Remove common words and punctuation
    const stopWords = new Set(['the', 'be', 'to', 'of', 'and', 'a', 'in', 'that', 'have', 'i', 'it', 'for', 'not', 'on', 'with', 'he', 'as', 'you', 'do', 'at']);
    const words = text.toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter(word => !stopWords.has(word));

    // Calculate word frequencies
    const wordFreq = {};
    words.forEach(word => {
        wordFreq[word] = (wordFreq[word] || 0) + 1;
    });

    // Sort by frequency and get top keywords
    return Object.entries(wordFreq)
        .sort(([, a], [, b]) => b - a)
        .slice(0, maxKeywords)
        .map(([word]) => word);
}

// Detect main topics using predefined categories
function detectTopics(text) {
    const topics = {
        technology: ['software', 'computer', 'programming', 'web', 'app', 'data', 'tech', 'code'],
        science: ['research', 'study', 'scientific', 'biology', 'physics', 'chemistry', 'experiment'],
        business: ['market', 'company', 'business', 'startup', 'finance', 'industry', 'product'],
        health: ['health', 'medical', 'disease', 'treatment', 'doctor', 'patient', 'medicine'],
        education: ['learn', 'student', 'school', 'university', 'education', 'course', 'teaching']
    };

    const foundTopics = new Set();
    const lowercaseText = text.toLowerCase();

    Object.entries(topics).forEach(([topic, keywords]) => {
        if (keywords.some(keyword => lowercaseText.includes(keyword))) {
            foundTopics.add(topic);
        }
    });

    return Array.from(foundTopics);
}

// Use browser's built-in language detection
function detectLanguage(text) {
    try {
        // Try using navigator.language first
        const userLang = navigator.language || navigator.userLanguage;
        
        // Basic language detection based on character sets
        const patterns = {
            chinese: /[\u4e00-\u9fff]/.test(text),
            japanese: /[\u3040-\u30ff]/.test(text),
            korean: /[\uac00-\ud7af]/.test(text),
            cyrillic: /[\u0400-\u04FF]/.test(text),
            arabic: /[\u0600-\u06FF]/.test(text),
        };

        for (const [lang, isDetected] of Object.entries(patterns)) {
            if (isDetected) return lang;
        }

        // Default to user's browser language if no specific script is detected
        return userLang.split('-')[0];
    } catch (e) {
        return 'en'; // Default to English if detection fails
    }
}

// Generate suggestions based on content analysis
function generateSuggestions(text, currentUrl) {
    const suggestions = [];
    const keywords = extractKeywords(text);
    const topics = detectTopics(text);
    const language = detectLanguage(text);

    // Add topic-based suggestions
    topics.forEach(topic => {
        suggestions.push({
            type: 'topic',
            text: `Explore more about ${topic}`,
            confidence: 0.8
        });
    });

    // Add keyword-based suggestions
    keywords.slice(0, 3).forEach(keyword => {
        suggestions.push({
            type: 'keyword',
            text: `Research more about "${keyword}"`,
            confidence: 0.6
        });
    });

    // Add language-based suggestions
    if (language !== 'en') {
        suggestions.push({
            type: 'language',
            text: `Translate this content from ${language} to your preferred language`,
            confidence: 0.9
        });
    }

    return suggestions;
}

// Analyze readability using Flesch-Kincaid Grade Level
function analyzeReadability(text) {
    const sentences = text.split(/[.!?]+/).length;
    const words = text.split(/\s+/).length;
    const syllables = countSyllables(text);

    const grade = 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
    return {
        grade: Math.round(grade * 10) / 10,
        words: words,
        sentences: sentences,
        syllables: syllables
    };
}

// Helper function to count syllables
function countSyllables(text) {
    return text.toLowerCase()
        .replace(/[^a-z]/g, '')
        .replace(/[^aeiou]+/g, ' ')
        .trim()
        .split(/\s+/).length;
}

// Export functions
window.OdLagnaUtils = {
    extractKeywords,
    detectTopics,
    detectLanguage,
    generateSuggestions,
    analyzeReadability
};