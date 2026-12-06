import EventParticipant from '../models/EventParticipant.js';
import Poll from '../models/Poll.js';
import PollVote from '../models/PollVote.js';
import Quiz from '../models/Quiz.js';
import QuizAttempt from '../models/QuizAttempt.js';
import AudienceQuestion from '../models/AudienceQuestion.js';
import { getConnectedParticipantCount } from './eventPresence.js';

export const ANALYTICS_DATE_RANGES = {
  all: { label: 'All time', ms: null },
  '24h': { label: 'Last 24 hours', ms: 24 * 60 * 60 * 1000 },
  '7d': { label: 'Last 7 days', ms: 7 * 24 * 60 * 60 * 1000 },
  '30d': { label: 'Last 30 days', ms: 30 * 24 * 60 * 60 * 1000 },
};

export function resolveDateRange(rawRange = 'all') {
  const normalized = typeof rawRange === 'string' ? rawRange.trim().toLowerCase() : 'all';
  const key = normalized || 'all';
  const config = ANALYTICS_DATE_RANGES[key];

  if (!config) {
    const error = new Error('Date filter range must be one of: all, 24h, 7d, 30d.');
    error.statusCode = 400;
    throw error;
  }

  return {
    range: key,
    label: config.label,
    sinceDate: config.ms ? new Date(Date.now() - config.ms) : null,
  };
}

function roundToOne(value) {
  return Number(Number(value || 0).toFixed(1));
}

function resolveAttemptCompletionTimestamp(attempt) {
  if (attempt.completedAt) {
    return new Date(attempt.completedAt).getTime();
  }
  if (Array.isArray(attempt.answers) && attempt.answers.length > 0) {
    const lastAns = attempt.answers[attempt.answers.length - 1];
    if (lastAns?.answeredAt) {
      return new Date(lastAns.answeredAt).getTime();
    }
  }
  return attempt.updatedAt ? new Date(attempt.updatedAt).getTime() : null;
}

export async function buildEventAnalytics(event, rawRange = 'all') {
  const { range, label, sinceDate } = resolveDateRange(rawRange);
  const eventId = event._id;

  const participantQuery = {
    eventId,
    ...(sinceDate ? { joinedAt: { $gte: sinceDate } } : {}),
  };
  const pollQuery = {
    eventId,
    ...(sinceDate ? { createdAt: { $gte: sinceDate } } : {}),
  };
  const quizQuery = {
    eventId,
    ...(sinceDate ? { createdAt: { $gte: sinceDate } } : {}),
  };
  const qaQuery = {
    eventId,
    ...(sinceDate ? { createdAt: { $gte: sinceDate } } : {}),
  };

  const [participantRecords, polls, quizzes, qaDocs] = await Promise.all([
    EventParticipant.find(participantQuery).select('userId joinedAt').lean(),
    Poll.find(pollQuery).sort({ createdAt: -1 }).lean(),
    Quiz.find(quizQuery).sort({ createdAt: -1 }).lean(),
    AudienceQuestion.find(qaQuery)
      .select(
        'participantId questionText status upvotesCount isPinned isHighlighted answerText answeredAt createdAt',
      )
      .lean(),
  ]);

  const pollIds = polls.map((p) => p._id);
  const quizIds = quizzes.map((q) => q._id);

  const pollVoteQuery = {
    eventId,
    pollId: { $in: pollIds },
    ...(sinceDate ? { votedAt: { $gte: sinceDate } } : {}),
  };
  const quizAttemptQuery = {
    eventId,
    quizId: { $in: quizIds },
    ...(sinceDate ? { createdAt: { $gte: sinceDate } } : {}),
  };

  const [pollVoteAgg, pollVoterIds, quizAttempts] = await Promise.all([
    pollIds.length > 0
      ? PollVote.aggregate([
          { $match: pollVoteQuery },
          {
            $facet: {
              totalsByPoll: [{ $group: { _id: '$pollId', totalVotes: { $sum: 1 } } }],
              optionCountsByPoll: [
                { $unwind: '$selectedOptions' },
                {
                  $group: {
                    _id: { pollId: '$pollId', optionIndex: '$selectedOptions' },
                    count: { $sum: 1 },
                  },
                },
              ],
            },
          },
        ])
      : Promise.resolve([]),
    pollIds.length > 0 ? PollVote.distinct('participantId', pollVoteQuery) : Promise.resolve([]),
    quizIds.length > 0
      ? QuizAttempt.find(quizAttemptQuery)
          .populate('participantId', 'name')
          .lean()
      : Promise.resolve([]),
  ]);

  // Unique participant tracking (zero double counting)
  const registeredUserSet = new Set(
    participantRecords.map((rec) => rec.userId?.toString()).filter(Boolean),
  );
  const pollVoterSet = new Set(pollVoterIds.map((id) => id?.toString()).filter(Boolean));
  const quizPlayerSet = new Set(
    quizAttempts
      .map((a) =>
        typeof a.participantId === 'object' && a.participantId?._id
          ? a.participantId._id.toString()
          : a.participantId?.toString(),
      )
      .filter(Boolean),
  );
  const qaAuthorSet = new Set(
    qaDocs.map((q) => q.participantId?.toString()).filter(Boolean),
  );

  const uniqueParticipantSet = new Set([
    ...registeredUserSet,
    ...pollVoterSet,
    ...quizPlayerSet,
    ...qaAuthorSet,
  ]);

  const totalRegisteredParticipants = registeredUserSet.size;
  const uniqueParticipantsJoined = uniqueParticipantSet.size;
  const connectedParticipants = getConnectedParticipantCount(eventId);
  const participationDenominator = Math.max(uniqueParticipantsJoined, totalRegisteredParticipants);

  // Poll analytics
  const pollFacet = pollVoteAgg?.[0] || {};
  const pollVoteTotalsMap = new Map(
    (pollFacet.totalsByPoll || []).map((row) => [row._id.toString(), row.totalVotes]),
  );
  const pollOptionCountsMap = new Map();
  for (const row of pollFacet.optionCountsByPoll || []) {
    const key = `${row._id.pollId.toString()}:${row._id.optionIndex}`;
    pollOptionCountsMap.set(key, row.count);
  }

  const pollStatusCounts = { draft: 0, active: 0, closed: 0 };
  let totalVotesReceived = 0;

  const pollBreakdown = polls.map((poll) => {
    const pollIdStr = poll._id.toString();
    if (pollStatusCounts[poll.status] !== undefined) {
      pollStatusCounts[poll.status] += 1;
    }

    const totalVotes = pollVoteTotalsMap.get(pollIdStr) || 0;
    totalVotesReceived += totalVotes;

    const options = (poll.options || []).map((text, index) => {
      const votes = pollOptionCountsMap.get(`${pollIdStr}:${index}`) || 0;
      const percentage = totalVotes > 0 ? roundToOne((votes / totalVotes) * 100) : 0;
      return {
        index,
        text,
        votes,
        percentage,
      };
    });

    const participationRate =
      participationDenominator > 0
        ? Math.min(100, roundToOne((totalVotes / participationDenominator) * 100))
        : 0;

    return {
      pollId: pollIdStr,
      question: poll.question,
      status: poll.status,
      allowMultipleAnswers: Boolean(poll.allowMultipleAnswers),
      totalVotes,
      participationRate,
      options,
      createdAt: poll.createdAt,
    };
  });

  const sortedByVotes = [...pollBreakdown].sort((a, b) => b.totalVotes - a.totalVotes);
  const mostPopularPoll =
    sortedByVotes.length > 0 && sortedByVotes[0].totalVotes > 0 ? sortedByVotes[0] : null;

  // Quiz analytics
  const attemptsByQuizId = new Map();
  for (const attempt of quizAttempts) {
    const qId = attempt.quizId.toString();
    if (!attemptsByQuizId.has(qId)) {
      attemptsByQuizId.set(qId, []);
    }
    attemptsByQuizId.get(qId).push(attempt);
  }

  const quizStatusCounts = { draft: 0, active: 0, completed: 0 };
  let totalQuizAttempts = 0;
  let totalCompletedQuizAttempts = 0;
  let totalQuizScoreSum = 0;
  let overallHighestQuizScore = 0;
  const allTopPerformers = [];

  const quizBreakdown = quizzes.map((quiz) => {
    const quizIdStr = quiz._id.toString();
    if (quizStatusCounts[quiz.status] !== undefined) {
      quizStatusCounts[quiz.status] += 1;
    }

    const attempts = attemptsByQuizId.get(quizIdStr) || [];
    const totalQuestions = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
    const isCompletedQuiz = quiz.status === 'completed';

    let scoreSum = 0;
    let highestScore = 0;
    let lowestScore = attempts.length > 0 ? Number.POSITIVE_INFINITY : 0;
    let completedCount = 0;
    let completionSecondsSum = 0;
    let completionSecondsCount = 0;
    let correctAnswersCount = 0;
    let incorrectAnswersCount = 0;

    const perQuestionStats = (quiz.questions || []).map((q, index) => ({
      questionIndex: index,
      questionText: q.questionText,
      totalAnswered: 0,
      correctCount: 0,
      incorrectCount: 0,
      accuracyRate: 0,
      ...(isCompletedQuiz
        ? {
            correctOptionIndex: q.correctOptionIndex,
            correctOptionText: q.options?.[q.correctOptionIndex] || '',
          }
        : {}),
    }));

    for (const attempt of attempts) {
      const score = Number(attempt.totalScore || 0);
      scoreSum += score;
      if (score > highestScore) highestScore = score;
      if (score < lowestScore) lowestScore = score;
      if (score > overallHighestQuizScore) overallHighestQuizScore = score;

      const answers = Array.isArray(attempt.answers) ? attempt.answers : [];
      const isAttemptCompleted =
        isCompletedQuiz ||
        Boolean(attempt.completedAt) ||
        (totalQuestions > 0 && answers.length >= totalQuestions);

      if (isAttemptCompleted) {
        completedCount += 1;
        const endMs = resolveAttemptCompletionTimestamp(attempt);
        const startMs = quiz.startsAt
          ? new Date(quiz.startsAt).getTime()
          : attempt.createdAt
            ? new Date(attempt.createdAt).getTime()
            : null;
        if (endMs !== null && startMs !== null && Number.isFinite(endMs) && Number.isFinite(startMs)) {
          completionSecondsSum += Math.max(0, (endMs - startMs) / 1000);
          completionSecondsCount += 1;
        }
      }

      let attemptCorrect = 0;
      let attemptWrong = 0;

      for (const ans of answers) {
        if (ans.isCorrect) {
          attemptCorrect += 1;
        } else {
          attemptWrong += 1;
        }
        const qStat = perQuestionStats[ans.questionIndex];
        if (qStat) {
          qStat.totalAnswered += 1;
          if (ans.isCorrect) {
            qStat.correctCount += 1;
          } else {
            qStat.incorrectCount += 1;
          }
        }
      }

      correctAnswersCount += attemptCorrect;
      incorrectAnswersCount += attemptWrong;

      const participantName =
        attempt.participantId &&
        typeof attempt.participantId === 'object' &&
        attempt.participantId.name
          ? attempt.participantId.name
          : 'Participant';

      allTopPerformers.push({
        quizId: quizIdStr,
        quizTitle: quiz.title,
        participantName,
        totalScore: score,
        correctAnswers: attemptCorrect,
        totalQuestions,
        completionStatus: isAttemptCompleted ? 'Completed' : 'In Progress',
        completedAt: attempt.completedAt || null,
      });
    }

    for (const qStat of perQuestionStats) {
      qStat.accuracyRate =
        qStat.totalAnswered > 0 ? roundToOne((qStat.correctCount / qStat.totalAnswered) * 100) : 0;
    }

    totalQuizAttempts += attempts.length;
    totalCompletedQuizAttempts += completedCount;
    totalQuizScoreSum += scoreSum;

    return {
      quizId: quizIdStr,
      title: quiz.title,
      status: quiz.status,
      totalQuestions,
      totalAttempts: attempts.length,
      completedAttempts: completedCount,
      completionRate: attempts.length > 0 ? roundToOne((completedCount / attempts.length) * 100) : 0,
      averageScore: attempts.length > 0 ? roundToOne(scoreSum / attempts.length) : 0,
      highestScore: attempts.length > 0 ? highestScore : 0,
      lowestScore: attempts.length > 0 && Number.isFinite(lowestScore) ? lowestScore : 0,
      averageCompletionTimeSeconds:
        completionSecondsCount > 0 ? roundToOne(completionSecondsSum / completionSecondsCount) : 0,
      correctAnswersCount,
      incorrectAnswersCount,
      questionAccuracy: perQuestionStats,
      createdAt: quiz.createdAt,
    };
  });

  allTopPerformers.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.correctAnswers !== a.correctAnswers) return b.correctAnswers - a.correctAnswers;
    return a.participantName.localeCompare(b.participantName, 'en', { sensitivity: 'base' });
  });

  const topQuizParticipants = allTopPerformers.slice(0, 10).map((row, idx) => ({
    rank: idx + 1,
    quizId: row.quizId,
    quizTitle: row.quizTitle,
    participantName: row.participantName,
    totalScore: row.totalScore,
    correctAnswers: row.correctAnswers,
    totalQuestions: row.totalQuestions,
    completionStatus: row.completionStatus,
  }));

  const averageQuizScore =
    totalQuizAttempts > 0 ? roundToOne(totalQuizScoreSum / totalQuizAttempts) : 0;
  const quizCompletionRate =
    totalQuizAttempts > 0
      ? roundToOne((totalCompletedQuizAttempts / totalQuizAttempts) * 100)
      : 0;

  // Q&A analytics
  const qaCounts = {
    total: qaDocs.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    answered: 0,
    totalUpvotes: 0,
  };
  let responseSecondsSum = 0;
  let responseSecondsCount = 0;

  for (const item of qaDocs) {
    if (qaCounts[item.status] !== undefined) {
      qaCounts[item.status] += 1;
    }
    qaCounts.totalUpvotes += Number(item.upvotesCount || 0);
    if (item.status === 'answered' && item.answeredAt && item.createdAt) {
      const diffSec = Math.max(
        0,
        (new Date(item.answeredAt).getTime() - new Date(item.createdAt).getTime()) / 1000,
      );
      responseSecondsSum += diffSec;
      responseSecondsCount += 1;
    }
  }

  const averageResponseTimeSeconds =
    responseSecondsCount > 0 ? roundToOne(responseSecondsSum / responseSecondsCount) : 0;

  const mostUpvotedQuestions = qaDocs
    .filter((q) => q.status === 'approved' || q.status === 'answered')
    .sort((a, b) => {
      if ((b.upvotesCount || 0) !== (a.upvotesCount || 0)) {
        return (b.upvotesCount || 0) - (a.upvotesCount || 0);
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .slice(0, 5)
    .map((q) => ({
      id: q._id.toString(),
      questionText: q.questionText,
      status: q.status,
      upvotesCount: Number(q.upvotesCount || 0),
      isPinned: Boolean(q.isPinned),
      isHighlighted: Boolean(q.isHighlighted),
      answerText: q.answerText || '',
      answeredAt: q.answeredAt || null,
      createdAt: q.createdAt,
    }));

  return {
    eventId: eventId.toString(),
    event: {
      id: eventId.toString(),
      title: event.title,
      eventCode: event.eventCode,
      location: event.location,
      status: event.status,
      isActive: Boolean(event.isActive),
      startDate: event.startDate,
      endDate: event.endDate,
    },
    dateFilter: {
      range,
      label,
      since: sinceDate ? sinceDate.toISOString() : null,
    },
    // Preserved top-level fields used by OrganizerLiveControlPage
    status: event.status,
    isActive: Boolean(event.isActive),
    participants: {
      registered: totalRegisteredParticipants,
      uniqueJoined: uniqueParticipantsJoined,
      connectedNow: connectedParticipants,
      pollVoters: pollVoterSet.size,
      quizParticipants: quizPlayerSet.size,
      qaContributors: qaAuthorSet.size,
    },
    overview: {
      totalRegisteredParticipants,
      uniqueParticipantsJoined,
      connectedParticipants,
      totalPolls: polls.length,
      totalVotes: totalVotesReceived,
      totalQuizzes: quizzes.length,
      totalQuizAttempts,
      averageQuizScore,
      highestQuizScore: totalQuizAttempts > 0 ? overallHighestQuizScore : 0,
      quizCompletionRate,
      totalQuestionsSubmitted: qaCounts.total,
      pendingQuestions: qaCounts.pending,
      approvedQuestions: qaCounts.approved,
      rejectedQuestions: qaCounts.rejected,
      answeredQuestions: qaCounts.answered,
      totalQaUpvotes: qaCounts.totalUpvotes,
    },
    polls: {
      total: polls.length,
      draft: pollStatusCounts.draft,
      active: pollStatusCounts.active,
      closed: pollStatusCounts.closed,
      totalVotes: totalVotesReceived,
      mostPopularPoll,
      items: pollBreakdown,
    },
    quizzes: {
      total: quizzes.length,
      draft: quizStatusCounts.draft,
      active: quizStatusCounts.active,
      completed: quizStatusCounts.completed,
      totalAttempts: totalQuizAttempts,
      completedAttempts: totalCompletedQuizAttempts,
      averageScore: averageQuizScore,
      highestScore: totalQuizAttempts > 0 ? overallHighestQuizScore : 0,
      completionRate: quizCompletionRate,
      topParticipants: topQuizParticipants,
      items: quizBreakdown,
    },
    qa: {
      total: qaCounts.total,
      pending: qaCounts.pending,
      approved: qaCounts.approved,
      rejected: qaCounts.rejected,
      answered: qaCounts.answered,
      totalUpvotes: qaCounts.totalUpvotes,
      averageResponseTimeSeconds,
      mostUpvotedQuestions,
    },
    charts: {
      participantEngagement: [
        { label: 'Registered', value: totalRegisteredParticipants },
        { label: 'Unique Joined', value: uniqueParticipantsJoined },
        { label: 'Connected Now', value: connectedParticipants },
        { label: 'Poll Voters', value: pollVoterSet.size },
        { label: 'Quiz Players', value: quizPlayerSet.size },
        { label: 'Q&A Authors', value: qaAuthorSet.size },
      ],
      qaActivity: [
        { label: 'Pending', value: qaCounts.pending, tone: 'amber' },
        { label: 'Approved', value: qaCounts.approved, tone: 'violet' },
        { label: 'Answered', value: qaCounts.answered, tone: 'emerald' },
        { label: 'Rejected', value: qaCounts.rejected, tone: 'rose' },
      ],
    },
  };
}
