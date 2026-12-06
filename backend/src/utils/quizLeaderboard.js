import QuizAttempt from '../models/QuizAttempt.js';

function resolveLastAnsweredTimestamp(attempt) {
  if (attempt.completedAt) {
    return new Date(attempt.completedAt).getTime();
  }
  if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
    const latest = attempt.answers[attempt.answers.length - 1];
    if (latest?.answeredAt) {
      return new Date(latest.answeredAt).getTime();
    }
  }
  return attempt.updatedAt ? new Date(attempt.updatedAt).getTime() : Number.MAX_SAFE_INTEGER;
}

export async function buildQuizLeaderboard(quiz) {
  const attempts = await QuizAttempt.find({
    quizId: quiz._id,
    eventId: quiz.eventId,
  })
    .populate('participantId', 'name')
    .lean();

  const totalQuestions = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  const hideOpenIndex =
    quiz.status === 'active' && quiz.questionStatus === 'open'
      ? quiz.currentQuestionIndex
      : -1;

  const rows = attempts.map((attempt) => {
    const participantName =
      attempt.participantId && typeof attempt.participantId === 'object' && attempt.participantId.name
        ? attempt.participantId.name
        : 'Participant';
    const rawAnswers = Array.isArray(attempt.answers) ? attempt.answers : [];
    const revealedAnswers =
      hideOpenIndex >= 0
        ? rawAnswers.filter((ans) => ans.questionIndex < hideOpenIndex)
        : rawAnswers;

    const totalScore = revealedAnswers.reduce(
      (sum, ans) => sum + Number(ans.pointsEarned || 0),
      0,
    );
    const correctAnswers = revealedAnswers.filter((ans) => ans.isCorrect).length;
    const wrongAnswers = revealedAnswers.filter((ans) => !ans.isCorrect).length;
    const answeredCount = rawAnswers.length;
    const isCompleted =
      quiz.status === 'completed' ||
      Boolean(attempt.completedAt) ||
      (totalQuestions > 0 && answeredCount >= totalQuestions);

    return {
      participantName,
      totalScore,
      correctAnswers,
      wrongAnswers,
      answeredCount,
      totalQuestions,
      completionStatus: isCompleted ? 'Completed' : 'In Progress',
      isCompleted,
      completedAt: attempt.completedAt || null,
      _tieTimestamp: resolveLastAnsweredTimestamp(attempt),
    };
  });

  rows.sort((a, b) => {
    if (b.totalScore !== a.totalScore) {
      return b.totalScore - a.totalScore;
    }
    if (a._tieTimestamp !== b._tieTimestamp) {
      return a._tieTimestamp - b._tieTimestamp;
    }
    return a.participantName.localeCompare(b.participantName, 'en', {
      sensitivity: 'base',
    });
  });

  return rows.map(({ _tieTimestamp, ...entry }, index) => ({
    rank: index + 1,
    ...entry,
  }));
}

export function sanitizeQuizForParticipant(quiz, { includeClosedAnswers = true } = {}) {
  const currentIdx = quiz.currentQuestionIndex;
  const totalQuestions = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
  const currentRaw =
    currentIdx >= 0 && currentIdx < totalQuestions ? quiz.questions[currentIdx] : null;

  const isCurrentRevealed =
    quiz.status === 'completed' ||
    (quiz.status === 'active' && quiz.questionStatus === 'closed');

  const currentQuestion = currentRaw
    ? {
        index: currentIdx,
        questionText: currentRaw.questionText,
        options: currentRaw.options,
        points: currentRaw.points,
        ...(isCurrentRevealed && includeClosedAnswers
          ? {
              correctOptionIndex: currentRaw.correctOptionIndex,
              explanation: currentRaw.explanation || '',
            }
          : {}),
      }
    : null;

  const remainingSeconds =
    quiz.status === 'active' &&
    quiz.questionStatus === 'open' &&
    quiz.questionEndsAt
      ? Math.max(0, Math.ceil((new Date(quiz.questionEndsAt).getTime() - Date.now()) / 1000))
      : 0;

  return {
    id: quiz._id.toString(),
    eventId: quiz.eventId.toString(),
    title: quiz.title,
    description: quiz.description || '',
    totalQuestions,
    durationPerQuestion: quiz.durationPerQuestion,
    status: quiz.status,
    currentQuestionIndex: quiz.currentQuestionIndex,
    questionStatus: quiz.questionStatus,
    questionStartedAt: quiz.questionStartedAt || null,
    questionEndsAt: quiz.questionEndsAt || null,
    remainingSeconds,
    startsAt: quiz.startsAt || null,
    endsAt: quiz.endsAt || null,
    currentQuestion,
  };
}

export function formatQuizForOrganizer(quiz, extra = {}) {
  return {
    id: quiz._id.toString(),
    eventId: quiz.eventId.toString(),
    organizerId: quiz.organizerId.toString(),
    title: quiz.title,
    description: quiz.description || '',
    questions: quiz.questions.map((q, index) => ({
      index,
      questionText: q.questionText,
      options: q.options,
      correctOptionIndex: q.correctOptionIndex,
      points: q.points,
      explanation: q.explanation || '',
    })),
    totalQuestions: quiz.questions.length,
    durationPerQuestion: quiz.durationPerQuestion,
    status: quiz.status,
    currentQuestionIndex: quiz.currentQuestionIndex,
    questionStatus: quiz.questionStatus,
    questionStartedAt: quiz.questionStartedAt || null,
    questionEndsAt: quiz.questionEndsAt || null,
    startsAt: quiz.startsAt || null,
    endsAt: quiz.endsAt || null,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
    ...extra,
  };
}
