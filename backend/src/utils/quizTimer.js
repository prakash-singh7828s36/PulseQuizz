import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import {
  emitLeaderboardUpdated,
  emitQuizQuestionEnded,
  emitQuizScoreUpdated,
  emitQuizTimer,
} from '../socket/index.js';
import { buildQuizLeaderboard } from './quizLeaderboard.js';

const activeTimers = new Map();

export function clearQuestionTimer(quizId) {
  const key = quizId?.toString();
  if (!key) return;
  const existing = activeTimers.get(key);
  if (existing?.intervalId) {
    clearInterval(existing.intervalId);
  }
  activeTimers.delete(key);
}

export function clearAllQuizTimers() {
  for (const [, entry] of activeTimers.entries()) {
    if (entry?.intervalId) {
      clearInterval(entry.intervalId);
    }
  }
  activeTimers.clear();
}

export async function publishQuestionClosureUpdates(quiz) {
  const qIdx = quiz.currentQuestionIndex;
  const question =
    qIdx >= 0 && qIdx < quiz.questions.length ? quiz.questions[qIdx] : null;

  const [leaderboard, attempts] = await Promise.all([
    buildQuizLeaderboard(quiz),
    QuizAttempt.find({ quizId: quiz._id }),
  ]);

  if (question) {
    emitQuizQuestionEnded(quiz.eventId, {
      quizId: quiz._id.toString(),
      questionIndex: qIdx,
      correctOptionIndex: question.correctOptionIndex,
      explanation: question.explanation || '',
      points: question.points,
      leaderboard,
    });
  }

  emitLeaderboardUpdated(quiz.eventId, quiz._id, leaderboard);

  for (const attempt of attempts) {
    const answerForQuestion = attempt.answers.find((a) => a.questionIndex === qIdx);
    emitQuizScoreUpdated(attempt.participantId, {
      eventId: quiz.eventId.toString(),
      quizId: quiz._id.toString(),
      questionIndex: qIdx,
      totalScore: attempt.totalScore,
      correctAnswers: attempt.correctAnswers,
      wrongAnswers: attempt.wrongAnswers,
      lastAnswer: answerForQuestion
        ? {
            questionIndex: answerForQuestion.questionIndex,
            selectedOptionIndex: answerForQuestion.selectedOptionIndex,
            isCorrect: answerForQuestion.isCorrect,
            pointsEarned: answerForQuestion.pointsEarned,
          }
        : null,
    });
  }

  return leaderboard;
}

export async function syncExpiredQuestionIfNeeded(quiz) {
  if (
    !quiz ||
    quiz.status !== 'active' ||
    quiz.questionStatus !== 'open' ||
    !quiz.questionEndsAt
  ) {
    return false;
  }

  const endsAtMs = new Date(quiz.questionEndsAt).getTime();
  if (Date.now() < endsAtMs) {
    return false;
  }

  clearQuestionTimer(quiz._id);
  quiz.questionStatus = 'closed';
  await quiz.save();
  await publishQuestionClosureUpdates(quiz);
  return true;
}

async function handleTimerExpiration(quizIdStr) {
  const entry = activeTimers.get(quizIdStr);
  if (!entry || entry.closing) return;
  entry.closing = true;

  try {
    clearQuestionTimer(quizIdStr);
    const quiz = await Quiz.findById(quizIdStr);
    if (!quiz || quiz.status !== 'active' || quiz.questionStatus !== 'open') {
      return;
    }

    quiz.questionStatus = 'closed';
    await quiz.save();
    await publishQuestionClosureUpdates(quiz);
  } catch (error) {
    console.error('Quiz timer closure error:', error.message);
  }
}

export function startQuestionTimer(quiz) {
  const quizIdStr = quiz._id.toString();
  clearQuestionTimer(quizIdStr);

  if (
    quiz.status !== 'active' ||
    quiz.questionStatus !== 'open' ||
    !quiz.questionEndsAt
  ) {
    return;
  }

  const endsAtMs = new Date(quiz.questionEndsAt).getTime();
  const emitTick = () => {
    const remainingSeconds = Math.max(0, Math.ceil((endsAtMs - Date.now()) / 1000));
    emitQuizTimer(quiz.eventId, {
      quizId: quizIdStr,
      questionIndex: quiz.currentQuestionIndex,
      remainingSeconds,
      durationPerQuestion: quiz.durationPerQuestion,
      questionEndsAt: quiz.questionEndsAt,
    });
    return remainingSeconds;
  };

  const initialRemaining = emitTick();
  if (initialRemaining <= 0) {
    void handleTimerExpiration(quizIdStr);
    return;
  }

  const intervalId = setInterval(() => {
    const remaining = emitTick();
    if (remaining <= 0) {
      void handleTimerExpiration(quizIdStr);
    }
  }, 1000);

  if (typeof intervalId.unref === 'function') {
    intervalId.unref();
  }

  activeTimers.set(quizIdStr, {
    intervalId,
    closing: false,
  });
}
