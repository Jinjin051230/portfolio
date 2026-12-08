# AI 사서 서버 함수 (librarian)

도서관 화면(`src/library/ai.ts`)이 부르는 Supabase 서버 함수예요. Claude(`claude-opus-5-5`)에게 묻고 JSON으로 돌려줘요.
도서관 주인 계정(profiles.is_owner)으로 로그인했을 때만 동작해요. 그 밖에는 화면이 기본 모드(낱말 규칙)로 돌아가요.

| task | 하는 일 |
|---|---|
| sort | 1F 빠른 입력함: 어디에 어떻게 저장할지 제안 (저장은 허락 뒤 화면이) |
| ask | 1F 사서에게 묻기: 보낸 기록 안에서 답 + 근거 기록 |
| recap | 4F 주간 리캡 |
| word | 3F 단어 카드 빈 칸 제안 |
| syllabus | 2F 강의 계획서(PDF) → 주차별 수업 전 노트 제안 |
| interview | 6F 면접 답변 피드백 |
| prompt | 8F 작업실: 이미지 프롬프트 써 주기 (ChatGPT 에 붙여 넣기용) |
| image | 8F 작업실: OpenAI 로 이미지 바로 만들기 (선택 · `OPENAI_API_KEY` 가 있을 때만) |

## 올리기 (처음 한 번)

1. Claude API 키 넣기: Supabase 대시보드 → Edge Functions → Secrets → `ANTHROPIC_API_KEY`
   - (선택) 이미지 바로 만들기: 같은 곳에 `OPENAI_API_KEY`. 모델을 바꾸려면 `OPENAI_IMAGE_MODEL` (기본 `gpt-image-1`)
2. 함수 올리기 (저장소 맨 위 폴더에서):

```bash
npx supabase login
npx supabase functions deploy librarian --project-ref <프로젝트 ref>
```

프로젝트 ref 는 `.env.local` 의 `VITE_SUPABASE_URL` 에서 `https://` 다음 부분이에요.
고친 뒤에는 2번의 deploy 만 다시 하면 돼요.
