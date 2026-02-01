// Gemini API Service for Od Lagna

class GeminiService {
    constructor() {
        this.baseUrl = 'https://generativelanguage.googleapis.com/v1beta';
        this.rateLimitDelay = 1000; // 1 second between requests
        this.lastRequestTime = 0;
    }

    async getApiKey() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['geminiApiKey'], (result) => {
                resolve(result.geminiApiKey);
            });
        });
    }

    async makeRequest(url, body, retries = 3) {
        // Rate limiting
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequestTime;
        if (timeSinceLastRequest < this.rateLimitDelay) {
            await new Promise(resolve => setTimeout(resolve, this.rateLimitDelay - timeSinceLastRequest));
        }

        for (let attempt = 0; attempt < retries; attempt++) {
            try {
                this.lastRequestTime = Date.now();
                const response = await fetch(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });

                if (response.status === 429) {
                    const backoffTime = Math.min(1000 * Math.pow(2, attempt), 10000);
                    console.warn(`Rate limited, waiting ${backoffTime}ms before retry ${attempt + 1}/${retries}`);
                    await new Promise(resolve => setTimeout(resolve, backoffTime));
                    continue;
                }

                if (!response.ok) {
                    throw new Error(`API request failed: ${response.status}`);
                }

                return await response.json();
            } catch (err) {
                if (attempt === retries - 1) throw err;
                await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
            }
        }
    }

    async analyzeContent(content) {
        const apiKey = await this.getApiKey();
        if (!apiKey) {
            throw new Error('Gemini API key not configured');
        }

        const data = await this.makeRequest(
            `${this.baseUrl}/models/gemini-pro:generateContent?key=${apiKey}`,
            {
                contents: [{
                    parts: [{
                        text: `Analyze this content and provide key insights, main topics, and suggested related research topics: ${content}`
                    }]
                }]
            }
        );

        return this.processGeminiResponse(data);
    }

    async generateSuggestions(content) {
        const apiKey = await this.getApiKey();
        if (!apiKey) {
            throw new Error('Gemini API key not configured');
        }

        const data = await this.makeRequest(
            `${this.baseUrl}/models/gemini-pro:generateContent?key=${apiKey}`,
            {
                contents: [{
                    parts: [{
                        text: `Based on this content, what are 3-5 related topics or areas that would be valuable to research next? Format as a JSON array of strings: ${content}`
                    }]
                }]
            }
        );

        return this.processSuggestionsResponse(data);
    }

    processGeminiResponse(data) {
        try {
            const response = data.candidates[0].content.parts[0].text;
            return {
                analysis: response,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            console.error('Error processing Gemini response:', error);
            return {
                analysis: 'Could not process the response',
                timestamp: new Date().toISOString()
            };
        }
    }

    processSuggestionsResponse(data) {
        try {
            const response = data.candidates[0].content.parts[0].text;
            // Try to parse JSON array from response
            let suggestions = JSON.parse(response);
            if (!Array.isArray(suggestions)) {
                suggestions = [response]; // Fallback if not JSON array
            }
            return suggestions;
        } catch (error) {
            console.error('Error processing suggestions:', error);
            return ['Could not generate suggestions'];
        }
    }

    // Test the API key
    async testApiKey(apiKey) {
        try {
            const data = await this.makeRequest(
                `${this.baseUrl}/models/gemini-pro:generateContent?key=${apiKey}`,
                {
                    contents: [{
                        parts: [{
                            text: 'Hello! Please respond with "OK" if you can receive this message.'
                        }]
                    }]
                },
                1 // Only 1 retry for testing
            );
            return true;
        } catch (error) {
            console.error('API key validation error:', error);
            return false;
        }
    }
}

// Export the service for both browser and service worker contexts
if (typeof window !== 'undefined') {
    window.GeminiService = GeminiService;
}
if (typeof self !== 'undefined') {
    self.GeminiService = GeminiService;
}