import mongoose from 'mongoose';
import Event from '../models/Event.js';
import EventParticipant from '../models/EventParticipant.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import {
  emitLeaderboardUpdated,
  emitQuizAnswerReceived,
  emitQuizCompleted,
  emitQuizQuestion,
  emitQuizStarted,
} from '../socket/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  buildQuizLeaderboard,
  formatQuizForOrganizer,
  sanitizeQuizForParticipant,
} from '../utils/quizLeaderboard.js';
import {
  clearQuestionTimer,
  publishQuestionClosureUpdates,
  startQuestionTimer,
  syncExpiredQuestionIfNeeded,
} from '../utils/quizTimer.js';

function assertObjectId(id, label = 'identifier') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    const error = new Error(`Invalid ${label}.`);
    error.statusCode = 400;
    throw error;
  }
}

function assertEventOrganizerOrAdmin(event, user) {
  if (user.role === 'admin') return;
  if (event.organizer.toString() !== user._id.toString()) {
    const error = new Error('You do not have permission to manage quizzes for this event.');
    error.statusCode = 403;
    throw error;
  }
}

function normalizeAndValidateQuestions(rawQuestions) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    const error = new Error('At least one question is required.');
    error.statusCode = 400;
    throw error;
  }

  if (rawQuestions.length > 50) {
    const error = new Error('A quiz cannot exceed 50 questions.');
    error.statusCode = 400;
    throw error;
  }

  return rawQuestions.map((raw, index) => {
    if (!raw || typeof raw !== 'object') {
      const error = new Error(`Question ${index + 1} is invalid.`);
      error.statusCode = 400;
      throw error;
    }

    const { questionText, options, correctOptionIndex, points = 100, explanation = '' } = raw;

    if (typeof questionText !== 'string' || questionText.trim().length < 3) {
      const error = new Error(`Question ${index + 1} text must be at least 3 characters.`);
      error.statusCode = 400;
      throw error;
    }

    if (!Array.isArray(options) || options.length < 2 || options.length > 6) {
      const error = new Error(`Question ${index + 1} must have between 2 and 6 options.`);
      error.statusCode = 400;
      throw error;
    }

    const cleanOptions = options.map((opt) => {
      if (typeof opt !== 'string' || !opt.trim()) {
        const error = new Error(`Question ${index + 1} contains an empty option.`);
        error.statusCode = 400;
        throw error;
      }
      return opt.trim();
    });

    if (new Set(cleanOptions.map((o) => o.toLowerCase())).size !== cleanOptions.length) {
      const error = new Error(`Question ${index + 1} options must be distinct.`);
      error.statusCode = 400;
      throw error;
    }

    if (
      !Number.isInteger(correctOptionIndex) ||
      correctOptionIndex < 0 ||
      correctOptionIndex >= cleanOptions.length
    ) {
      const error = new Error(`Question ${index + 1} has an invalid correct answer selection.`);
      error.statusCode = 400;
      throw error;
    }

    if (typeof points !== 'number' || !Number.isFinite(points) || points <= 0 || points > 10000) {
      const error = new Error(`Question ${index + 1} points must be a positive number.`);
      error.statusCode = 400;
      throw error;
    }

    if (typeof explanation !== 'string') {
      const error = new Error(`Question ${index + 1} explanation must be text.`);
      error.statusCode = 400;
      throw error;
    }

    return {
      questionText: questionText.trim(),
      options: cleanOptions,
      correctOptionIndex,
      points: Math.round(points),
      explanation: explanation.trim(),
    };
  });
}

async function getOrganizerProgressSummary(quiz) {
  const attempts = await QuizAttempt.find({ quizId: quiz._id }).lean();
  const currentIdx = quiz.currentQuestionIndex;
  const answeredCurrentCount =
    currentIdx >= 0
      ? attempts.filter((attempt) =>
          attempt.answers.some((ans) => ans.questionIndex === currentIdx),
        ).length
      : 0;

  return {
    totalParticipantsAttempted: attempts.length,
    answeredCurrentCount,
  };
}

function sanitizeAttemptForParticipant(quiz, attempt) {
  if (!attempt) {
    return null;
  }

  const revealedAnswers = [];
  let visibleScore = 0;
  let visibleCorrect = 0;
  let visibleWrong = 0;

  for (const ans of attempt.answers) {
    const qIdx = ans.questionIndex;
    const isQuestionClosed =
      quiz.status === 'completed' ||
      qIdx < quiz.currentQuestionIndex ||
      (qIdx === quiz.currentQuestionIndex && quiz.questionStatus === 'closed');

    if (isQuestionClosed) {
      visibleScore += ans.pointsEarned;
      if (ans.isCorrect) visibleCorrect += 1;
      else visibleWrong += 1;
    }

    const q = quiz.questions[qIdx];
    revealedAnswers.push({
      questionIndex: qIdx,
      questionText: q?.questionText || '',
      options: q?.options || [],
      selectedOptionIndex: ans.selectedOptionIndex,
      answeredAt: ans.answeredAt,
      isRevealed: isQuestionClosed,
      ...(isQuestionClosed
        ? {
            isCorrect: ans.isCorrect,
            pointsEarned: ans.pointsEarned,
            correctOptionIndex: q?.correctOptionIndex,
            explanation: q?.explanation || '',
          }
        : {}),
    });
  }

  const currentAnswer =
    quiz.currentQuestionIndex >= 0
      ? revealedAnswers.find((a) => a.questionIndex === quiz.currentQuestionIndex) || null
      : null;

  return {
    totalScore: visibleScore,
    correctAnswers: visibleCorrect,
    wrongAnswers: visibleWrong,
    answeredCount: attempt.answers.length,
    completedAt: attempt.completedAt || null,
    currentAnswer,
    answers: revealedAnswers,
  };
}

export const createQuiz = asyncHandler(async (req, res, next) => {
  const {
    eventId,
    title,
    description = '',
    questions,
    durationPerQuestion = 30,
  } = req.body || {};

  assertObjectId(eventId, 'event ID');

  if (typeof title !== 'string' || title.trim().length < 3) {
    const error = new Error('Quiz title must be at least 3 characters.');
    error.statusCode = 400;
    return next(error);
  }

  if (typeof description !== 'string') {
    const error = new Error('Description must be text.');
    error.statusCode = 400;
    return next(error);
  }

  if (!Number.isInteger(durationPerQuestion) || durationPerQuestion < 5 || durationPerQuestion > 300) {
    const error = new Error('Duration per question must be an integer between 5 and 300 seconds.');
    error.statusCode = 400;
    return next(error);
  }

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const normalizedQuestions = normalizeAndValidateQuestions(questions);

  const quiz = await Quiz.create({
    eventId: event._id,
    organizerId: event.organizer,
    title: title.trim(),
    description: description.trim(),
    questions: normalizedQuestions,
    durationPerQuestion,
    status: 'draft',
    currentQuestionIndex: -1,
    questionStatus: 'closed',
  });

  res.status(201).json({
    success: true,
    message: 'Quiz created as draft.',
    quiz: formatQuizForOrganizer(quiz, {
      progress: { totalParticipantsAttempted: 0, answeredCurrentCount: 0 },
      leaderboard: [],
    }),
  });
});

export const listEventQuizzes = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  const quizzes = await Quiz.find({ eventId: event._id }).sort({ createdAt: -1 });
  const enriched = await Promise.all(
    quizzes.map(async (quiz) => {
      await syncExpiredQuestionIfNeeded(quiz);
      const [progress, leaderboard] = await Promise.all([
        getOrganizerProgressSummary(quiz),
        buildQuizLeaderboard(quiz),
      ]);
      return formatQuizForOrganizer(quiz, { progress, leaderboard });
    }),
  );

  res.status(200).json({
    success: true,
    quizzes: enriched,
  });
});

export const getQuizById = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  await syncExpiredQuestionIfNeeded(quiz);

  const [progress, leaderboard] = await Promise.all([
    getOrganizerProgressSummary(quiz),
    buildQuizLeaderboard(quiz),
  ]);

  res.status(200).json({
    success: true,
    quiz: formatQuizForOrganizer(quiz, { progress, leaderboard }),
  });
});

export const updateDraftQuiz = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (quiz.status !== 'draft') {
    const error = new Error('Only draft quizzes can be edited.');
    error.statusCode = 400;
    return next(error);
  }

  const { title, description, questions, durationPerQuestion } = req.body || {};

  if (title !== undefined) {
    if (typeof title !== 'string' || title.trim().length < 3) {
      const error = new Error('Quiz title must be at least 3 characters.');
      error.statusCode = 400;
      return next(error);
    }
    quiz.title = title.trim();
  }

  if (description !== undefined) {
    if (typeof description !== 'string') {
      const error = new Error('Description must be text.');
      error.statusCode = 400;
      return next(error);
    }
    quiz.description = description.trim();
  }

  if (durationPerQuestion !== undefined) {
    if (!Number.isInteger(durationPerQuestion) || durationPerQuestion < 5 || durationPerQuestion > 300) {
      const error = new Error('Duration per question must be between 5 and 300 seconds.');
      error.statusCode = 400;
      return next(error);
    }
    quiz.durationPerQuestion = durationPerQuestion;
  }

  if (questions !== undefined) {
    quiz.questions = normalizeAndValidateQuestions(questions);
  }

  await quiz.save();

  res.status(200).json({
    success: true,
    message: 'Draft quiz updated.',
    quiz: formatQuizForOrganizer(quiz, {
      progress: { totalParticipantsAttempted: 0, answeredCurrentCount: 0 },
      leaderboard: [],
    }),
  });
});

export const startQuiz = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (!event.isActive || ['completed', 'cancelled'].includes(event.status)) {
    const error = new Error('Quizzes cannot be started for an inactive, completed, or cancelled event.');
    error.statusCode = 400;
    return next(error);
  }

  if (quiz.status !== 'draft') {
    const error = new Error('Only draft quizzes can be started.');
    error.statusCode = 400;
    return next(error);
  }

  const anotherActive = await Quiz.exists({
    eventId: quiz.eventId,
    status: 'active',
    _id: { $ne: quiz._id },
  });

  if (anotherActive) {
    const error = new Error('Another quiz is already active for this event.');
    error.statusCode = 409;
    return next(error);
  }

  const now = new Date();
  quiz.status = 'active';
  quiz.currentQuestionIndex = 0;
  quiz.questionStatus = 'open';
  quiz.startsAt = now;
  quiz.questionStartedAt = now;
  quiz.questionEndsAt = new Date(now.getTime() + quiz.durationPerQuestion * 1000);
  await quiz.save();

  const participantPayload = sanitizeQuizForParticipant(quiz, {
    includeClosedAnswers: false,
  });

  emitQuizStarted(quiz.eventId, participantPayload);
  emitQuizQuestion(quiz.eventId, participantPayload);
  startQuestionTimer(quiz);

  res.status(200).json({
    success: true,
    message: 'Quiz started. Question 1 is live.',
    quiz: formatQuizForOrganizer(quiz, {
      progress: { totalParticipantsAttempted: 0, answeredCurrentCount: 0 },
      leaderboard: [],
    }),
  });
});

export const nextQuizQuestion = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (quiz.status !== 'active') {
    const error = new Error('Only an active quiz can progress to the next question.');
    error.statusCode = 400;
    return next(error);
  }

  const { closeCurrentOnly = false } = req.body || {};
  clearQuestionTimer(quiz._id);

  if (quiz.questionStatus === 'open') {
    quiz.questionStatus = 'closed';
    await quiz.save();
    await publishQuestionClosureUpdates(quiz);
  }

  if (closeCurrentOnly) {
    const [progress, leaderboard] = await Promise.all([
      getOrganizerProgressSummary(quiz),
      buildQuizLeaderboard(quiz),
    ]);

    res.status(200).json({
      success: true,
      message: 'Current question closed and correct answer revealed.',
      quiz: formatQuizForOrganizer(quiz, { progress, leaderboard }),
    });
    return;
  }

  const nextIndex = quiz.currentQuestionIndex + 1;
  if (nextIndex >= quiz.questions.length) {
    const error = new Error('You are already on the final question. Finish the quiz to complete it.');
    error.statusCode = 400;
    return next(error);
  }

  const now = new Date();
  quiz.currentQuestionIndex = nextIndex;
  quiz.questionStatus = 'open';
  quiz.questionStartedAt = now;
  quiz.questionEndsAt = new Date(now.getTime() + quiz.durationPerQuestion * 1000);
  await quiz.save();

  const participantPayload = sanitizeQuizForParticipant(quiz, {
    includeClosedAnswers: false,
  });
  emitQuizQuestion(quiz.eventId, participantPayload);
  startQuestionTimer(quiz);

  const [progress, leaderboard] = await Promise.all([
    getOrganizerProgressSummary(quiz),
    buildQuizLeaderboard(quiz),
  ]);

  res.status(200).json({
    success: true,
    message: `Moved to question ${nextIndex + 1}.`,
    quiz: formatQuizForOrganizer(quiz, { progress, leaderboard }),
  });
});

export const finishQuiz = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (quiz.status !== 'active') {
    const error = new Error('Only an active quiz can be finished.');
    error.statusCode = 400;
    return next(error);
  }

  clearQuestionTimer(quiz._id);
  const wasOpen = quiz.questionStatus === 'open';
  const now = new Date();

  quiz.questionStatus = 'closed';
  quiz.status = 'completed';
  quiz.endsAt = now;
  await quiz.save();

  await QuizAttempt.updateMany(
    { quizId: quiz._id, completedAt: null },
    { $set: { completedAt: now } },
  );

  if (wasOpen) {
    await publishQuestionClosureUpdates(quiz);
  }

  const [progress, leaderboard] = await Promise.all([
    getOrganizerProgressSummary(quiz),
    buildQuizLeaderboard(quiz),
  ]);

  emitLeaderboardUpdated(quiz.eventId, quiz._id, leaderboard);
  emitQuizCompleted(quiz.eventId, {
    quiz: sanitizeQuizForParticipant(quiz, { includeClosedAnswers: true }),
    leaderboard,
  });

  res.status(200).json({
    success: true,
    message: 'Quiz completed and final leaderboard published.',
    quiz: formatQuizForOrganizer(quiz, { progress, leaderboard }),
  });
});

export const deleteDraftQuiz = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  assertEventOrganizerOrAdmin(event, req.user);

  if (quiz.status !== 'draft') {
    const error = new Error('Only draft quizzes can be deleted.');
    error.statusCode = 400;
    return next(error);
  }

  await QuizAttempt.deleteMany({ quizId: quiz._id });
  await quiz.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Draft quiz deleted.',
  });
});

export const getActiveQuizForEvent = asyncHandler(async (req, res, next) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (req.user.role === 'participant') {
    if (!event.isActive) {
      const error = new Error('This event is currently inactive.');
      error.statusCode = 403;
      return next(error);
    }

    const joined = await EventParticipant.exists({
      eventId: event._id,
      userId: req.user._id,
    });
    if (!joined) {
      const error = new Error('Join this event before participating in live quizzes.');
      error.statusCode = 403;
      return next(error);
    }
  } else {
    assertEventOrganizerOrAdmin(event, req.user);
  }

  const activeQuiz = await Quiz.findOne({ eventId: event._id, status: 'active' });

  if (!activeQuiz) {
    const latestCompleted = await Quiz.findOne({
      eventId: event._id,
      status: 'completed',
    }).sort({ endsAt: -1, updatedAt: -1 });

    let recentCompletedQuiz = null;
    if (latestCompleted) {
      const [leaderboard, myAttemptDoc] = await Promise.all([
        buildQuizLeaderboard(latestCompleted),
        req.user.role === 'participant'
          ? QuizAttempt.findOne({
              quizId: latestCompleted._id,
              participantId: req.user._id,
            })
          : null,
      ]);
      recentCompletedQuiz = {
        ...sanitizeQuizForParticipant(latestCompleted, { includeClosedAnswers: true }),
        leaderboard,
        myAttempt: sanitizeAttemptForParticipant(latestCompleted, myAttemptDoc),
      };
    }

    res.status(200).json({
      success: true,
      quiz: null,
      recentCompletedQuiz,
      serverNow: new Date().toISOString(),
    });
    return;
  }

  await syncExpiredQuestionIfNeeded(activeQuiz);

  const [leaderboard, myAttemptDoc] = await Promise.all([
    buildQuizLeaderboard(activeQuiz),
    req.user.role === 'participant'
      ? QuizAttempt.findOne({
          quizId: activeQuiz._id,
          participantId: req.user._id,
        })
      : null,
  ]);

  res.status(200).json({
    success: true,
    quiz: sanitizeQuizForParticipant(activeQuiz, { includeClosedAnswers: true }),
    myAttempt: sanitizeAttemptForParticipant(activeQuiz, myAttemptDoc),
    leaderboard,
    recentCompletedQuiz: null,
    serverNow: new Date().toISOString(),
  });
});

export const submitQuizAnswer = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (!event.isActive) {
    const error = new Error('This event is currently inactive.');
    error.statusCode = 403;
    return next(error);
  }

  const isJoined = await EventParticipant.exists({
    eventId: quiz.eventId,
    userId: req.user._id,
  });

  if (!isJoined) {
    const error = new Error('Only joined participants can submit quiz answers.');
    error.statusCode = 403;
    return next(error);
  }

  if (quiz.status !== 'active') {
    const error = new Error('This quiz is not currently active.');
    error.statusCode = 400;
    return next(error);
  }

  await syncExpiredQuestionIfNeeded(quiz);

  if (
    quiz.questionStatus !== 'open' ||
    !quiz.questionEndsAt ||
    Date.now() > new Date(quiz.questionEndsAt).getTime()
  ) {
    const error = new Error('Time has expired for the current question.');
    error.statusCode = 400;
    return next(error);
  }

  const activeIdx = quiz.currentQuestionIndex;
  const activeQuestion = quiz.questions[activeIdx];
  if (!activeQuestion) {
    const error = new Error('No active question is available.');
    error.statusCode = 400;
    return next(error);
  }

  const { selectedOptionIndex, questionIndex } = req.body || {};

  if (questionIndex !== undefined && questionIndex !== activeIdx) {
    const error = new Error('Submitted question index does not match the active question.');
    error.statusCode = 400;
    return next(error);
  }

  if (
    !Number.isInteger(selectedOptionIndex) ||
    selectedOptionIndex < 0 ||
    selectedOptionIndex >= activeQuestion.options.length
  ) {
    const error = new Error('Selected option index is invalid.');
    error.statusCode = 400;
    return next(error);
  }

  let attempt = await QuizAttempt.findOne({
    quizId: quiz._id,
    participantId: req.user._id,
  });

  if (attempt && attempt.answers.some((ans) => ans.questionIndex === activeIdx)) {
    const error = new Error('You have already answered this question.');
    error.statusCode = 409;
    return next(error);
  }

  const isCorrect = selectedOptionIndex === activeQuestion.correctOptionIndex;
  const pointsEarned = isCorrect ? activeQuestion.points : 0;
  const answeredAt = new Date();

  if (!attempt) {
    attempt = new QuizAttempt({
      quizId: quiz._id,
      eventId: quiz.eventId,
      participantId: req.user._id,
      answers: [],
      totalScore: 0,
      correctAnswers: 0,
      wrongAnswers: 0,
    });
  }

  attempt.answers.push({
    questionIndex: activeIdx,
    selectedOptionIndex,
    isCorrect,
    pointsEarned,
    answeredAt,
  });

  attempt.totalScore = attempt.answers.reduce((sum, ans) => sum + ans.pointsEarned, 0);
  attempt.correctAnswers = attempt.answers.filter((ans) => ans.isCorrect).length;
  attempt.wrongAnswers = attempt.answers.filter((ans) => !ans.isCorrect).length;

  if (activeIdx >= quiz.questions.length - 1) {
    attempt.completedAt = answeredAt;
  }

  await attempt.save();

  const progress = await getOrganizerProgressSummary(quiz);
  emitQuizAnswerReceived(quiz.eventId, {
    quizId: quiz._id.toString(),
    questionIndex: activeIdx,
    answeredCount: progress.answeredCurrentCount,
    totalParticipantsAttempted: progress.totalParticipantsAttempted,
  });

  res.status(201).json({
    success: true,
    message: 'Answer locked in. Results will be revealed when the question closes.',
    questionIndex: activeIdx,
    selectedOptionIndex,
    answeredAt,
  });
});

export const getMyQuizResult = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const isJoined = await EventParticipant.exists({
    eventId: quiz.eventId,
    userId: req.user._id,
  });

  if (!isJoined) {
    const error = new Error('Only joined participants can view their quiz results.');
    error.statusCode = 403;
    return next(error);
  }

  await syncExpiredQuestionIfNeeded(quiz);

  const [attempt, leaderboard] = await Promise.all([
    QuizAttempt.findOne({ quizId: quiz._id, participantId: req.user._id }),
    buildQuizLeaderboard(quiz),
  ]);

  res.status(200).json({
    success: true,
    quiz: sanitizeQuizForParticipant(quiz, { includeClosedAnswers: true }),
    myResult: sanitizeAttemptForParticipant(quiz, attempt),
    leaderboard,
  });
});

export const getQuizLeaderboard = asyncHandler(async (req, res, next) => {
  assertObjectId(req.params.id, 'quiz ID');

  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) {
    const error = new Error('Quiz not found.');
    error.statusCode = 404;
    return next(error);
  }

  const event = await Event.findById(quiz.eventId);
  if (!event) {
    const error = new Error('Event not found.');
    error.statusCode = 404;
    return next(error);
  }

  if (req.user.role === 'participant') {
    if (!event.isActive) {
      const error = new Error('This event is currently inactive.');
      error.statusCode = 403;
      return next(error);
    }
    const isJoined = await EventParticipant.exists({
      eventId: event._id,
      userId: req.user._id,
    });
    if (!isJoined) {
      const error = new Error('Only joined participants can view the quiz leaderboard.');
      error.statusCode = 403;
      return next(error);
    }
  } else {
    assertEventOrganizerOrAdmin(event, req.user);
  }

  await syncExpiredQuestionIfNeeded(quiz);

  const leaderboard = await buildQuizLeaderboard(quiz);

  res.status(200).json({
    success: true,
    quizId: quiz._id.toString(),
    eventId: quiz.eventId.toString(),
    status: quiz.status,
    leaderboard,
  });
});
