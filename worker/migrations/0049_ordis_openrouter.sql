-- Ordis 04B: the third free brain is OpenRouter (Cerebras now asks for a card). Only the default order changes;
-- an order the admin already set keeps its place (orderOf adds a missing brain at the end).
UPDATE settings SET value = 'gemini,groq,openrouter' WHERE key = 'ORDIS_AI_ORDER' AND value = 'gemini,groq,cerebras';
