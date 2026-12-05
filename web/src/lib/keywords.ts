// Порт extractKeywords: хэштеги + слова длиннее 3 символов (без стоп-слов), максимум 15 тегов
const STOP = new Set(["и", "в", "на", "что", "как", "это", "по", "для", "но", "а", "ты", "мы", "вы", "они", "с", "у", "к", "из"]);
export function extractKeywords(text: string): string[] {
  const tags = [...text.matchAll(/#([a-zA-Z0-9_а-яА-Я]+)/g)].map((m) => m[1].toLowerCase());
  const words = [...new Set(text.toLowerCase().replace(/[^a-zA-Z0-9а-яА-Я\s]/g, " ").split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w)))];
  return [...new Set([...tags, ...words])].slice(0, 15);
}
