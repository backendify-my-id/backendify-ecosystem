'use server';

import fs from 'fs';
import path from 'path';

const RULES_FILE = path.join(process.cwd(), 'src/data/chatbot-rules.json');

export interface ChatbotRule {
  id: string;
  deviceId: string; // Specific device ID or 'all'
  keyword: string;
  replyText: string;
  createdAt: string;
}

function ensureRulesFile() {
  const dir = path.dirname(RULES_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(RULES_FILE)) {
    fs.writeFileSync(RULES_FILE, JSON.stringify([]));
  }
}

export async function getChatbotRules(): Promise<ChatbotRule[]> {
  try {
    ensureRulesFile();
    const data = fs.readFileSync(RULES_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (e) {
    console.error('getChatbotRules error:', e);
    return [];
  }
}

export async function saveChatbotRule(rule: { deviceId: string; keyword: string; replyText: string }) {
  try {
    ensureRulesFile();
    const rules = await getChatbotRules();
    
    const cleanKeyword = rule.keyword.trim().toLowerCase();
    const existingIndex = rules.findIndex(r => r.keyword === cleanKeyword && r.deviceId === rule.deviceId);
    
    if (existingIndex > -1) {
      rules[existingIndex].replyText = rule.replyText;
    } else {
      rules.push({
        id: Math.random().toString(36).substring(2, 11),
        deviceId: rule.deviceId,
        keyword: cleanKeyword,
        replyText: rule.replyText,
        createdAt: new Date().toISOString(),
      });
    }
    
    fs.writeFileSync(RULES_FILE, JSON.stringify(rules, null, 2));
    return { success: true };
  } catch (error: any) {
    console.error('saveChatbotRule error:', error);
    return { success: false, error: error.message };
  }
}

export async function deleteChatbotRule(id: string) {
  try {
    ensureRulesFile();
    const rules = await getChatbotRules();
    const filtered = rules.filter(r => r.id !== id);
    fs.writeFileSync(RULES_FILE, JSON.stringify(filtered, null, 2));
    return { success: true };
  } catch (error: any) {
    console.error('deleteChatbotRule error:', error);
    return { success: false, error: error.message };
  }
}
