const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  let str = String(value);

  // Neutralize CSV formula injection in spreadsheet tools
  if (FORMULA_PREFIX_REGEX.test(str)) {
    str = `'${str}`;
  }

  const needsQuoting =
    str.includes(',') ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r') ||
    str.startsWith(' ') ||
    str.endsWith(' ');

  if (needsQuoting) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return str;
}

export function buildCsvDocument(headers, rows) {
  const headerLine = headers.map((cell) => escapeCsvCell(cell)).join(',');
  const dataLines = rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(','));
  return [headerLine, ...dataLines].join('\r\n');
}

export function formatAnalyticsCsv(analytics, exportType) {
  const type = typeof exportType === 'string' ? exportType.trim().toLowerCase() : '';

  if (type === 'overview') {
    const o = analytics.overview;
    const headers = ['Metric', 'Value', 'Date Range'];
    const rangeLabel = analytics.dateFilter?.label || 'All time';
    const rows = [
      ['Event Title', analytics.event?.title || '', rangeLabel],
      ['Event Code', analytics.event?.eventCode || '', rangeLabel],
      ['Event Status', analytics.event?.status || '', rangeLabel],
      ['Total Registered Participants', o.totalRegisteredParticipants, rangeLabel],
      ['Unique Participants Joined', o.uniqueParticipantsJoined, rangeLabel],
      ['Currently Connected Participants', o.connectedParticipants, rangeLabel],
      ['Total Polls Created', o.totalPolls, rangeLabel],
      ['Total Poll Votes Received', o.totalVotes, rangeLabel],
      ['Total Quizzes Created', o.totalQuizzes, rangeLabel],
      ['Total Quiz Attempts', o.totalQuizAttempts, rangeLabel],
      ['Average Quiz Score', o.averageQuizScore, rangeLabel],
      ['Highest Quiz Score', o.highestQuizScore, rangeLabel],
      ['Quiz Completion Rate (%)', o.quizCompletionRate, rangeLabel],
      ['Total Questions Submitted', o.totalQuestionsSubmitted, rangeLabel],
      ['Pending Questions', o.pendingQuestions, rangeLabel],
      ['Approved Questions', o.approvedQuestions, rangeLabel],
      ['Rejected Questions', o.rejectedQuestions, rangeLabel],
      ['Answered Questions', o.answeredQuestions, rangeLabel],
      ['Total Q&A Upvotes', o.totalQaUpvotes, rangeLabel],
    ];
    return buildCsvDocument(headers, rows);
  }

  if (type === 'polls') {
    const headers = [
      'Poll Question',
      'Poll Status',
      'Total Votes',
      'Participation Rate (%)',
      'Option',
      'Option Votes',
      'Option Percentage (%)',
    ];
    const rows = [];
    for (const poll of analytics.polls?.items || []) {
      if (!poll.options || poll.options.length === 0) {
        rows.push([
          poll.question,
          poll.status,
          poll.totalVotes,
          poll.participationRate,
          '',
          0,
          0,
        ]);
      } else {
        for (const opt of poll.options) {
          rows.push([
            poll.question,
            poll.status,
            poll.totalVotes,
            poll.participationRate,
            opt.text,
            opt.votes,
            opt.percentage,
          ]);
        }
      }
    }
    return buildCsvDocument(headers, rows);
  }

  if (type === 'quizzes') {
    const headers = [
      'Quiz Title',
      'Quiz Status',
      'Total Questions',
      'Total Attempts',
      'Completed Attempts',
      'Completion Rate (%)',
      'Average Score',
      'Highest Score',
      'Lowest Score',
      'Average Completion Time (s)',
      'Correct Answers',
      'Incorrect Answers',
    ];
    const rows = (analytics.quizzes?.items || []).map((quiz) => [
      quiz.title,
      quiz.status,
      quiz.totalQuestions,
      quiz.totalAttempts,
      quiz.completedAttempts,
      quiz.completionRate,
      quiz.averageScore,
      quiz.highestScore,
      quiz.lowestScore,
      quiz.averageCompletionTimeSeconds,
      quiz.correctAnswersCount,
      quiz.incorrectAnswersCount,
    ]);
    return buildCsvDocument(headers, rows);
  }

  if (type === 'qa') {
    const qa = analytics.qa || {};
    const headers = [
      'Record Type',
      'Label / Question',
      'Status / Metric',
      'Upvotes / Value',
      'Response Time (s)',
      'Answer Text',
    ];
    const rows = [
      ['Summary', 'Total Questions', 'Count', qa.total || 0, '', ''],
      ['Summary', 'Pending Questions', 'Count', qa.pending || 0, '', ''],
      ['Summary', 'Approved Questions', 'Count', qa.approved || 0, '', ''],
      ['Summary', 'Rejected Questions', 'Count', qa.rejected || 0, '', ''],
      ['Summary', 'Answered Questions', 'Count', qa.answered || 0, '', ''],
      ['Summary', 'Total Upvotes', 'Count', qa.totalUpvotes || 0, '', ''],
      [
        'Summary',
        'Average Response Time',
        'Seconds',
        qa.averageResponseTimeSeconds || 0,
        qa.averageResponseTimeSeconds || 0,
        '',
      ],
    ];
    for (const q of qa.mostUpvotedQuestions || []) {
      const responseSec =
        q.answeredAt && q.createdAt
          ? Number(
              Math.max(
                0,
                (new Date(q.answeredAt).getTime() - new Date(q.createdAt).getTime()) / 1000,
              ).toFixed(1),
            )
          : '';
      rows.push([
        'Question',
        q.questionText,
        q.status,
        q.upvotesCount,
        responseSec,
        q.answerText || '',
      ]);
    }
    return buildCsvDocument(headers, rows);
  }

  const error = new Error('Export type must be one of: overview, polls, quizzes, qa.');
  error.statusCode = 400;
  throw error;
}
