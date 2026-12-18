/**
 * Gemini API client for equation-to-LaTeX conversion
 */

const { providers } = require('../providers');
const { PROMPT, formatLaTeX } = require('./transcription');

const API_BASE_URL = 'https://generativelanguage.googleapis.com/v1';
const { model } = providers.gemini;

function modelURL(apiKey, suffix = '') {
  const url = new URL(`${API_BASE_URL}/models/${model}${suffix}`);
  url.searchParams.set('key', apiKey);
  return url;
}

async function testGeminiKey(apiKey) {
  const response = await fetch(modelURL(apiKey), { signal: AbortSignal.timeout(15000) });
  if (response.ok) return;
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    throw new Error('Invalid or unauthorized Gemini API key');
  }
  if (response.status === 404) throw new Error(`${model} is unavailable for this key`);
  throw new Error(`Gemini connection test failed (HTTP ${response.status})`);
}

async function sendImageToGemini(base64Image, apiKey) {
  const requestBody = {
    contents: [{
      parts: [
        { text: PROMPT },
        {
          inline_data: {
            mime_type: 'image/png',
            data: base64Image
          }
        }
      ]
    }],
    generationConfig: {
      maxOutputTokens: 2048, // Increased limit for longer LaTeX outputs
      temperature: 0.1 // Lower temperature for more deterministic, faster responses
    }
  };
  
  try {
    const response = await fetch(modelURL(apiKey, ':generateContent'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(60000)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `API request failed with status ${response.status}`;
      
      try {
        const errorJson = JSON.parse(errorText);
        if (errorJson.error && errorJson.error.message) {
          errorMessage = errorJson.error.message;
        }
      } catch (e) {
        // If parsing fails, use the raw error text
        if (errorText) {
          errorMessage = `${errorMessage}: ${errorText}`;
        }
      }
      
      // Handle specific error codes
      if (response.status === 401) {
        throw new Error(`Invalid API key: ${errorMessage}`);
      } else if (response.status === 429) {
        throw new Error(`Rate limit exceeded: ${errorMessage}`);
      } else if (response.status >= 500) {
        throw new Error(`Server error: ${errorMessage}`);
      } else {
        throw new Error(errorMessage);
      }
    }
    
    const responseData = await response.json();
    return responseData;
  } catch (error) {
    // Re-throw our custom errors, wrap network errors
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new Error(`Network error: ${error.message}. Please check your internet connection.`);
    }
    throw error;
  }
}

/**
 * Extracts LaTeX code from Gemini API response
 * @param {Object} apiResponse - Response object from Gemini API
 * @returns {string} Extracted LaTeX code
 */
function extractLaTeXFromResponse(apiResponse) {
  try {
    if (!apiResponse || !apiResponse.candidates || apiResponse.candidates.length === 0) {
      throw new Error('API response has no candidates');
    }
    
    const candidate = apiResponse.candidates[0];
    
    if (!candidate.content || !candidate.content.parts || candidate.content.parts.length === 0) {
      throw new Error('API response candidate has no content parts');
    }
    
    const textPart = candidate.content.parts[0];
    
    if (!textPart.text || typeof textPart.text !== 'string') {
      throw new Error('API response does not contain text content');
    }
    
    return formatLaTeX(textPart.text);
  } catch (error) {
    throw new Error(`Failed to extract LaTeX from response: ${error.message}`);
  }
}

async function transcribeWithGemini(base64Image, apiKey) {
  return extractLaTeXFromResponse(await sendImageToGemini(base64Image, apiKey));
}

module.exports = { transcribeWithGemini, testGeminiKey };

