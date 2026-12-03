import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { SUBJECT_OPTIONS, type SubjectOption } from '../shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_GEMINI_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface SocraticTurnInput {
  actionType: 'question' | 'message' | 'hint' | 'continue' | 'solution' | 'tutor_step';
  subject: SubjectOption;
  mode: 'chat' | 'tutor';
  currentStep: number;
  selfAttemptCount: number;
  pendingCheckQuestion: string | null;
  history: Array<{
    sender: 'student' | 'assistant' | 'system';
    content: string;
    imageDataUrl?: string | null;
  }>;
  latestText: string;
  latestImageDataUrl?: string | null;
}

export interface SocraticTurnResult {
  reply: string;
  detectedSubject: SubjectOption;
  conversationTitle: string;
  studentAttemptDetected: boolean;
  attemptIsCorrect: boolean;
  checkQuestion: string;
  suggestNotebookTitle: string;
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  return { mimeType, data: match[2] };
}

function buildSystemInstruction(input: SocraticTurnInput): string {
  const baseRules = `Bạn là gia sư AI Socratic của ThinkBridge dành cho học sinh Việt Nam.
Phong cách: Thân thiện, khích lệ, ngắn gọn, dễ hiểu trên cả điện thoại. Dùng tiếng Việt chuẩn, trình bày từng bước rõ ràng.

NGUYÊN TẮC CỐT LÕI:
1. KHÔNG BAO GIỜ đưa ngay đáp án cuối cùng hay bài giải hoàn chỉnh ở lượt đầu hoặc khi học sinh chưa tự thử.
2. Luôn hướng dẫn từng bước nhỏ, nhắc khái niệm cốt lõi và đặt một câu hỏi dẫn dắt để học sinh tự suy nghĩ.
3. Nếu học sinh gửi ảnh bài tập: đọc kỹ đề bài trong ảnh, tóm tắt lại đề ngắn gọn rồi gợi ý bước 1.
4. Đánh giá trung thực xem tin nhắn mới nhất của học sinh có phải là một "nỗ lực tự giải / trả lời thử" (studentAttemptDetected) hay không:
   - TRUE nếu học sinh nêu phép tính, hướng làm, câu trả lời thử, giả thuyết, hoặc trả lời câu hỏi kiểm tra trước đó (dù còn sai hoặc chưa đầy đủ).
   - FALSE nếu học sinh chỉ hỏi đề bài, nói "em không biết", "giải hộ em", "cho đáp án đi", hoặc chào hỏi.
5. Nếu studentAttemptDetected = true, đánh giá xem hướng làm/câu trả lời đó có đúng hoặc đi đúng hướng không (attemptIsCorrect). Khen ngợi điểm làm được và chỉ nhẹ nhàng chỗ cần chỉnh nếu sai.
6. Môn học hợp lệ cho detectedSubject: ${SUBJECT_OPTIONS.join(', ')}. Nếu người dùng đang chọn "Chung", hãy tự phân loại vào môn phù hợp nhất.`;

  if (input.actionType === 'hint') {
    return `${baseRules}

NHIỆM VỤ LƯỢT NÀY (GỢI Ý THÊM):
Học sinh bấm nút "Gợi ý thêm" ở bước ${input.currentStep}.
Hãy đưa ra 1 gợi ý nhỏ hơn, cụ thể hơn cho bước hiện tại (ví dụ công thức cần nhớ hoặc cách biến đổi đầu tiên), TUYỆT ĐỐI chưa đưa đáp án cuối cùng. Đặt lại 1 câu hỏi gợi mở ngắn.`;
  }

  if (input.actionType === 'continue') {
    return `${baseRules}

NHIỆM VỤ LƯỢT NÀY (TIẾP TỤC):
Học sinh bấm nút "Tiếp tục" (đang ở bước ${input.currentStep}).
Hãy dẫn sang bước tiếp theo của bài toán một cách ngắn gọn và yêu cầu học sinh thử tính hoặc chọn hướng tiếp theo.`;
  }

  if (input.actionType === 'solution') {
    return `${baseRules}

NHIỆM VỤ LƯỢT NÀY (MỞ LỜI GIẢI CHI TIẾT):
Học sinh ĐÃ tự thử (${input.selfAttemptCount} lần) nên hệ thống cho phép xem lời giải.
Hãy trình bày lời giải đầy đủ từng bước thật rõ ràng, giải thích vì sao làm như vậy, chỉ ra đáp án cuối cùng và 1 lưu ý nhỏ để tránh sai sót lần sau.`;
  }

  if (input.mode === 'tutor') {
    return `${baseRules}

NHIỆM VỤ CHẾ ĐỘ AI TUTOR (BƯỚC ${input.currentStep}):
Chia bài học/bài tập thành các bước rõ ràng (Bước 1, Bước 2, Bước 3...). Chỉ tập trung vào bước hiện tại, kiểm tra xem học sinh hiểu chưa trước khi qua bước sau.`;
  }

  return baseRules;
}

export async function generateSocraticTurn(input: SocraticTurnInput): Promise<SocraticTurnResult> {
  const ai = getAiClient();
  const systemInstruction = buildSystemInstruction(input);

  const contents: Array<{
    role: 'user' | 'model';
    parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
  }> = [];

  // Include up to last 10 messages for context
  const recentHistory = input.history.slice(-10);
  for (const msg of recentHistory) {
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    if (msg.imageDataUrl) {
      const parsed = parseDataUrl(msg.imageDataUrl);
      if (parsed) {
        parts.push({ inlineData: parsed });
      }
    }
    if (msg.content.trim()) {
      parts.push({ text: msg.content });
    }
    if (parts.length > 0) {
      contents.push({
        role: msg.sender === 'student' ? 'user' : 'model',
        parts,
      });
    }
  }

  // Append current turn prompt
  const currentParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
  if (input.latestImageDataUrl) {
    const parsed = parseDataUrl(input.latestImageDataUrl);
    if (parsed) {
      currentParts.push({ inlineData: parsed });
    }
  }

  let turnPrompt = input.latestText.trim();
  if (input.actionType === 'hint') {
    turnPrompt = '[Học sinh nhấn nút: Gợi ý thêm cho bước hiện tại]';
  } else if (input.actionType === 'continue') {
    turnPrompt = '[Học sinh nhấn nút: Tiếp tục sang bước kế tiếp]';
  } else if (input.actionType === 'solution') {
    turnPrompt = '[Học sinh đã tự thử và nhấn nút: Xem lời giải chi tiết]';
  } else if (!turnPrompt && input.latestImageDataUrl) {
    turnPrompt = 'Em gửi ảnh bài tập này, thầy/cô AI hướng dẫn em từng bước làm nhé.';
  }

  if (input.pendingCheckQuestion && input.actionType === 'message') {
    turnPrompt = `(Câu hỏi kiểm tra trước đó: "${input.pendingCheckQuestion}")\nPhản hồi của học sinh: ${turnPrompt}`;
  }

  currentParts.push({ text: turnPrompt });
  contents.push({ role: 'user', parts: currentParts });

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Câu trả lời tiếng Việt từng bước cho học sinh.',
              },
              detectedSubject: {
                type: Type.STRING,
                description: 'Một trong các môn: Chung, Toán, Ngữ văn, Tiếng Anh, Vật lý, Hóa học, Sinh học, Tin học.',
              },
              conversationTitle: {
                type: Type.STRING,
                description: 'Tiêu đề ngắn gọn 4-7 từ tiếng Việt cho bài tập này.',
              },
              studentAttemptDetected: {
                type: Type.BOOLEAN,
                description: 'True nếu học sinh có tự thử giải, nêu phép tính, đáp án thử hoặc lập luận.',
              },
              attemptIsCorrect: {
                type: Type.BOOLEAN,
                description: 'True nếu phần tự thử của học sinh đúng hoặc đi đúng hướng.',
              },
              checkQuestion: {
                type: Type.STRING,
                description: 'Câu hỏi kiểm tra ngắn 1-2 câu để học sinh tự trả lời tiếp theo.',
              },
              suggestNotebookTitle: {
                type: Type.STRING,
                description: 'Gợi ý tiêu đề ngắn để lưu vào sổ tay ôn tập.',
              },
            },
            required: [
              'reply',
              'detectedSubject',
              'conversationTitle',
              'studentAttemptDetected',
              'attemptIsCorrect',
              'checkQuestion',
              'suggestNotebookTitle',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      const parsed = JSON.parse(rawText) as Partial<SocraticTurnResult>;
      const validSubject = SUBJECT_OPTIONS.includes(parsed.detectedSubject as SubjectOption)
        ? (parsed.detectedSubject as SubjectOption)
        : input.subject;

      return {
        reply: parsed.reply?.trim() || 'Em hãy thử chia nhỏ đề bài và nêu bước đầu tiên mình nghĩ tới nhé.',
        detectedSubject: input.subject !== 'Chung' ? input.subject : validSubject,
        conversationTitle: parsed.conversationTitle?.trim() || 'Bài tập mới',
        studentAttemptDetected: Boolean(parsed.studentAttemptDetected),
        attemptIsCorrect: Boolean(parsed.attemptIsCorrect),
        checkQuestion: parsed.checkQuestion?.trim() || 'Em thử nêu bước tiếp theo hoặc đáp án dự đoán của mình xem sao?',
        suggestNotebookTitle: parsed.suggestNotebookTitle?.trim() || parsed.conversationTitle?.trim() || 'Kiến thức cần ôn',
      };
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 600));
      }
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('AI_SERVICE_UNAVAILABLE');
}
