import { useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Quiz {
  id: number;
  course_id: number;
  title: string;
  description: string;
  passing_score: number;
  time_limit_minutes?: number;
  attempts_allowed: number;
  questions_count?: number;
  created_at: string;
}

interface Question {
  id: number;
  quiz_id: number;
  question_text: string;
  question_type: "multiple_choice" | "true_false" | "short_answer" | "essay";
  position: number;
  points: number;
  options?: QuizOption[];
}

interface QuizOption {
  id: number;
  question_id: number;
  option_text: string;
  is_correct: boolean;
}

interface Assignment {
  id: number;
  course_id: number;
  title: string;
  description: string;
  due_date: string;
  points: number;
  instructions: string;
  created_at: string;
}

interface TabType {
  id: "quizzes" | "assignments";
  label: string;
  icon: string;
}

const TABS: TabType[] = [
  { id: "quizzes", label: "Quizzes", icon: "📝" },
  { id: "assignments", label: "Assignments", icon: "📋" },
];

export function QuizAssignmentManagement({ courseId }: { courseId: number }) {
  const [activeTab, setActiveTab] = useState<"quizzes" | "assignments">("quizzes");
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Quiz form state
  const [showQuizForm, setShowQuizForm] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<Quiz | null>(null);
  const [quizFormData, setQuizFormData] = useState({
    title: "",
    description: "",
    passing_score: 70,
    time_limit_minutes: 0,
    attempts_allowed: 1,
  });

  // Question form state
  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [showQuestions, setShowQuestions] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [showQuestionForm, setShowQuestionForm] = useState(false);
  const [questionFormData, setQuestionFormData] = useState({
    question_text: "",
    question_type: "multiple_choice" as Question["question_type"],
    points: 1,
  });
  const [options, setOptions] = useState<{ text: string; isCorrect: boolean }[]>([
    { text: "", isCorrect: false },
    { text: "", isCorrect: false },
  ]);

  // Assignment form state
  const [showAssignmentForm, setShowAssignmentForm] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [assignmentFormData, setAssignmentFormData] = useState({
    title: "",
    description: "",
    instructions: "",
    due_date: "",
    points: 100,
  });

  // Load quizzes
  useEffect(() => {
    if (activeTab === "quizzes") {
      loadQuizzes();
    } else {
      loadAssignments();
    }
  }, [activeTab, courseId]);

  const loadQuizzes = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setQuizzes(data.course?.quizzes || []);
      }
    } catch (error) {
      console.error("Failed to load quizzes:", error);
      showMessage("❌ Failed to load quizzes");
    } finally {
      setLoading(false);
    }
  };

  const loadAssignments = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/api/admin-courses/${courseId}`, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        setAssignments(data.course?.assignments || []);
      }
    } catch (error) {
      console.error("Failed to load assignments:", error);
      showMessage("❌ Failed to load assignments");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  // QUIZ HANDLERS
  const handleCreateQuiz = () => {
    setEditingQuiz(null);
    setQuizFormData({
      title: "",
      description: "",
      passing_score: 70,
      time_limit_minutes: 0,
      attempts_allowed: 1,
    });
    setShowQuizForm(true);
  };

  const handleEditQuiz = (quiz: Quiz) => {
    setEditingQuiz(quiz);
    setQuizFormData({
      title: quiz.title,
      description: quiz.description,
      passing_score: quiz.passing_score,
      time_limit_minutes: quiz.time_limit_minutes || 0,
      attempts_allowed: quiz.attempts_allowed,
    });
    setShowQuizForm(true);
  };

  const handleSaveQuiz = async () => {
    if (!quizFormData.title.trim()) {
      showMessage("❌ Please enter quiz title");
      return;
    }

    setSubmitting(true);
    try {
      const method = editingQuiz ? "PATCH" : "POST";
      const url = editingQuiz
        ? `${API_URL}/api/admin-courses/${courseId}/quizzes/${editingQuiz.id}`
        : `${API_URL}/api/admin-courses/${courseId}/quizzes`;

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(quizFormData),
      });

      if (response.ok) {
        showMessage(editingQuiz ? "✅ Quiz updated" : "✅ Quiz created");
        setShowQuizForm(false);
        loadQuizzes();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to save quiz"}`);
      }
    } catch (error) {
      console.error("Error saving quiz:", error);
      showMessage("❌ Error saving quiz");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuiz = async (quizId: number) => {
    if (!confirm("Are you sure you want to delete this quiz?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/quizzes/${quizId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (response.ok) {
        showMessage("✅ Quiz deleted");
        loadQuizzes();
      } else {
        showMessage("❌ Failed to delete quiz");
      }
    } catch (error) {
      console.error("Error deleting quiz:", error);
      showMessage("❌ Error deleting quiz");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewQuestions = async (quiz: Quiz) => {
    setSelectedQuiz(quiz);
    setShowQuestions(true);
    // Load questions for this quiz
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/quizzes/${quiz.id}`,
        {
          credentials: "include",
        }
      );
      if (response.ok) {
        const data = await response.json();
        setQuestions(data.quiz?.questions || []);
      }
    } catch (error) {
      console.error("Failed to load questions:", error);
    }
  };

  const handleAddQuestion = async () => {
    if (!selectedQuiz) return;

    if (!questionFormData.question_text.trim()) {
      showMessage("❌ Please enter question text");
      return;
    }

    if (
      questionFormData.question_type === "multiple_choice" &&
      options.filter((o) => o.text.trim()).length < 2
    ) {
      showMessage("❌ Please add at least 2 options");
      return;
    }

    if (
      (questionFormData.question_type === "multiple_choice" ||
        questionFormData.question_type === "true_false") &&
      options.filter((o) => o.text.trim()).filter((o) => o.isCorrect).length !== 1
    ) {
      showMessage("❌ Please mark exactly one correct answer");
      return;
    }

    setSubmitting(true);
    try {
      const questionData = {
        question_text: questionFormData.question_text,
        question_type: questionFormData.question_type,
        points: questionFormData.points,
        options: questionFormData.question_type === "multiple_choice" ||
          questionFormData.question_type === "true_false"
          ? options.filter((o) => o.text.trim())
          : [],
      };

      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/quizzes/${selectedQuiz.id}/questions`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(questionData),
        }
      );

      if (response.ok) {
        showMessage("✅ Question added");
        setQuestionFormData({
          question_text: "",
          question_type: "multiple_choice",
          points: 1,
        });
        setOptions([
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
        ]);
        setShowQuestionForm(false);
        // Reload questions
        handleViewQuestions(selectedQuiz);
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to add question"}`);
      }
    } catch (error) {
      console.error("Error adding question:", error);
      showMessage("❌ Error adding question");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!selectedQuiz) return;
    if (!confirm("Delete this question?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/quizzes/${selectedQuiz.id}/questions/${questionId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (response.ok) {
        showMessage("✅ Question deleted");
        handleViewQuestions(selectedQuiz);
      } else {
        showMessage("❌ Failed to delete question");
      }
    } catch (error) {
      console.error("Error deleting question:", error);
      showMessage("❌ Error deleting question");
    } finally {
      setSubmitting(false);
    }
  };

  // ASSIGNMENT HANDLERS
  const handleCreateAssignment = () => {
    setEditingAssignment(null);
    setAssignmentFormData({
      title: "",
      description: "",
      instructions: "",
      due_date: "",
      points: 100,
    });
    setShowAssignmentForm(true);
  };

  const handleEditAssignment = (assignment: Assignment) => {
    setEditingAssignment(assignment);
    setAssignmentFormData({
      title: assignment.title,
      description: assignment.description,
      instructions: assignment.instructions,
      due_date: assignment.due_date,
      points: assignment.points,
    });
    setShowAssignmentForm(true);
  };

  const handleSaveAssignment = async () => {
    if (!assignmentFormData.title.trim()) {
      showMessage("❌ Please enter assignment title");
      return;
    }

    if (!assignmentFormData.due_date) {
      showMessage("❌ Please set a due date");
      return;
    }

    setSubmitting(true);
    try {
      const method = editingAssignment ? "PATCH" : "POST";
      const url = editingAssignment
        ? `${API_URL}/api/admin-courses/${courseId}/assignments/${editingAssignment.id}`
        : `${API_URL}/api/admin-courses/${courseId}/assignments`;

      const response = await fetch(url, {
        method,
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assignmentFormData),
      });

      if (response.ok) {
        showMessage(editingAssignment ? "✅ Assignment updated" : "✅ Assignment created");
        setShowAssignmentForm(false);
        loadAssignments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to save assignment"}`);
      }
    } catch (error) {
      console.error("Error saving assignment:", error);
      showMessage("❌ Error saving assignment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAssignment = async (assignmentId: number) => {
    if (!confirm("Are you sure you want to delete this assignment?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-courses/${courseId}/assignments/${assignmentId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (response.ok) {
        showMessage("✅ Assignment deleted");
        loadAssignments();
      } else {
        showMessage("❌ Failed to delete assignment");
      }
    } catch (error) {
      console.error("Error deleting assignment:", error);
      showMessage("❌ Error deleting assignment");
    } finally {
      setSubmitting(false);
    }
  };

  const getQuestionIcon = (type: string) => {
    const icons: Record<string, string> = {
      multiple_choice: "🔘",
      true_false: "✓✗",
      short_answer: "📝",
      essay: "📄",
    };
    return icons[type] || "❓";
  };

  return (
    <div style={{ padding: "20px" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "24px",
        }}
      >
        <h2 style={{ margin: 0 }}>📚 Quizzes & Assignments</h2>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: "12px", marginBottom: "20px", borderBottom: "1px solid #e0e0e0" }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: "12px 16px",
              background: activeTab === tab.id ? "#6bb998" : "transparent",
              color: activeTab === tab.id ? "white" : "#666",
              border: "none",
              borderRadius: "6px 6px 0 0",
              fontSize: "14px",
              fontWeight: "600",
              cursor: "pointer",
              transition: "all 0.3s",
            }}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Message */}
      {message && (
        <div
          style={{
            padding: "12px 16px",
            background: message.includes("❌") ? "#ffebee" : "#e8f5e9",
            color: message.includes("❌") ? "#d32f2f" : "#2e7d32",
            borderRadius: "8px",
            marginBottom: "16px",
            fontSize: "14px",
          }}
        >
          {message}
        </div>
      )}

      {/* QUIZZES TAB */}
      {activeTab === "quizzes" && (
        <div>
          {/* Create Button */}
          <div style={{ marginBottom: "20px" }}>
            <button
              onClick={handleCreateQuiz}
              style={{
                padding: "10px 20px",
                background: "#6bb998",
                color: "white",
                border: "none",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              + Create Quiz
            </button>
          </div>

          {/* Quiz Form */}
          {showQuizForm && (
            <div
              style={{
                background: "#f9f9f9",
                padding: "20px",
                borderRadius: "12px",
                marginBottom: "20px",
                border: "1px solid #e0e0e0",
              }}
            >
              <h3 style={{ marginTop: 0 }}>
                {editingQuiz ? "✏️ Edit Quiz" : "📝 Create New Quiz"}
              </h3>

              {/* Title */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Quiz Title *
                </label>
                <input
                  type="text"
                  value={quizFormData.title}
                  onChange={(e) =>
                    setQuizFormData({ ...quizFormData, title: e.target.value })
                  }
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    boxSizing: "border-box",
                  }}
                  placeholder="Quiz title..."
                />
              </div>

              {/* Description */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Description
                </label>
                <textarea
                  value={quizFormData.description}
                  onChange={(e) =>
                    setQuizFormData({ ...quizFormData, description: e.target.value })
                  }
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    boxSizing: "border-box",
                    minHeight: "100px",
                    fontFamily: "inherit",
                  }}
                  placeholder="Quiz description..."
                />
              </div>

              {/* Grid for settings */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                {/* Passing Score */}
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Passing Score (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={quizFormData.passing_score}
                    onChange={(e) =>
                      setQuizFormData({
                        ...quizFormData,
                        passing_score: parseInt(e.target.value) || 0,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Max Attempts */}
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Max Attempts
                  </label>
                  <input
                    type="number"
                    min="-1"
                    value={quizFormData.attempts_allowed}
                    onChange={(e) =>
                      setQuizFormData({
                        ...quizFormData,
                        attempts_allowed: parseInt(e.target.value) || 1,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Time Limit */}
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Time Limit (minutes, 0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={quizFormData.time_limit_minutes}
                    onChange={(e) =>
                      setQuizFormData({
                        ...quizFormData,
                        time_limit_minutes: parseInt(e.target.value) || 0,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={handleSaveQuiz}
                  disabled={submitting}
                  style={{
                    padding: "10px 20px",
                    background: "#2e7d32",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  {submitting ? "Saving..." : "Save Quiz"}
                </button>
                <button
                  onClick={() => setShowQuizForm(false)}
                  style={{
                    padding: "10px 20px",
                    background: "#ddd",
                    color: "#333",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Quizzes List */}
          {loading && (
            <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
              Loading quizzes...
            </div>
          )}

          {!loading && (
            <div>
              {quizzes.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px",
                    color: "#999",
                    background: "#f9f9f9",
                    borderRadius: "8px",
                  }}
                >
                  No quizzes yet. Create one to get started!
                </div>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Title
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Passing Score
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Attempts
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Questions
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: "600" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {quizzes.map((quiz) => (
                      <tr key={quiz.id} style={{ borderBottom: "1px solid #e0e0e0" }}>
                        <td style={{ padding: "12px 16px" }}>
                          <strong>{quiz.title}</strong>
                          <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
                            {quiz.description?.substring(0, 50)}
                            {quiz.description && quiz.description.length > 50 ? "..." : ""}
                          </div>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span style={{ background: "#e3f2fd", color: "#1976d2", padding: "4px 8px", borderRadius: "4px", fontSize: "12px", fontWeight: "600" }}>
                            {quiz.passing_score}%
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {quiz.attempts_allowed < 0 ? "Unlimited" : quiz.attempts_allowed}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span style={{ background: "#f0f4c3", color: "#827717", padding: "4px 8px", borderRadius: "4px", fontSize: "12px", fontWeight: "600" }}>
                            {quiz.questions_count || 0}
                          </span>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                            <button
                              onClick={() => handleViewQuestions(quiz)}
                              style={{
                                padding: "6px 10px",
                                background: "#e3f2fd",
                                color: "#1976d2",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Questions
                            </button>
                            <button
                              onClick={() => handleEditQuiz(quiz)}
                              style={{
                                padding: "6px 10px",
                                background: "#fff3e0",
                                color: "#f57c00",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteQuiz(quiz.id)}
                              disabled={submitting}
                              style={{
                                padding: "6px 10px",
                                background: "#ffebee",
                                color: "#d32f2f",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Questions Modal */}
          {showQuestions && selectedQuiz && (
            <div
              style={{
                position: "fixed",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: "rgba(0,0,0,0.5)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 1000,
              }}
              onClick={() => setShowQuestions(false)}
            >
              <div
                style={{
                  background: "white",
                  borderRadius: "12px",
                  padding: "24px",
                  maxWidth: "700px",
                  maxHeight: "80vh",
                  overflow: "auto",
                  width: "90%",
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <h3 style={{ marginTop: 0 }}>❓ Questions for "{selectedQuiz.title}"</h3>

                {/* Add Question Form */}
                {!showQuestionForm ? (
                  <button
                    onClick={() => setShowQuestionForm(true)}
                    style={{
                      width: "100%",
                      padding: "12px",
                      background: "#e8f5e9",
                      color: "#2e7d32",
                      border: "2px dashed #2e7d32",
                      borderRadius: "8px",
                      fontSize: "14px",
                      fontWeight: "600",
                      cursor: "pointer",
                      marginBottom: "16px",
                    }}
                  >
                    + Add Question
                  </button>
                ) : (
                  <div style={{ background: "#f9f9f9", padding: "16px", borderRadius: "8px", marginBottom: "16px" }}>
                    <h4 style={{ marginTop: 0 }}>Add New Question</h4>

                    {/* Question Text */}
                    <div style={{ marginBottom: "12px" }}>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                        Question *
                      </label>
                      <textarea
                        value={questionFormData.question_text}
                        onChange={(e) =>
                          setQuestionFormData({ ...questionFormData, question_text: e.target.value })
                        }
                        style={{
                          width: "100%",
                          padding: "8px",
                          border: "1px solid #ddd",
                          borderRadius: "4px",
                          fontSize: "12px",
                          boxSizing: "border-box",
                          minHeight: "80px",
                          fontFamily: "inherit",
                        }}
                        placeholder="Question text..."
                      />
                    </div>

                    {/* Question Type */}
                    <div style={{ marginBottom: "12px" }}>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                        Question Type *
                      </label>
                      <select
                        value={questionFormData.question_type}
                        onChange={(e) => {
                          const type = e.target.value as "multiple_choice" | "true_false" | "short_answer" | "essay";
                          setQuestionFormData({ ...questionFormData, question_type: type });
                          if (type === "true_false") {
                            setOptions([
                              { text: "True", isCorrect: false },
                              { text: "False", isCorrect: false },
                            ]);
                          }
                        }}
                        style={{
                          width: "100%",
                          padding: "8px",
                          border: "1px solid #ddd",
                          borderRadius: "4px",
                          fontSize: "12px",
                          boxSizing: "border-box",
                        }}
                      >
                        <option value="multiple_choice">🔘 Multiple Choice</option>
                        <option value="true_false">✓✗ True/False</option>
                        <option value="short_answer">📝 Short Answer</option>
                        <option value="essay">📄 Essay</option>
                      </select>
                    </div>

                    {/* Points */}
                    <div style={{ marginBottom: "12px" }}>
                      <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                        Points
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={questionFormData.points}
                        onChange={(e) =>
                          setQuestionFormData({
                            ...questionFormData,
                            points: parseInt(e.target.value) || 1,
                          })
                        }
                        style={{
                          width: "100%",
                          padding: "8px",
                          border: "1px solid #ddd",
                          borderRadius: "4px",
                          fontSize: "12px",
                          boxSizing: "border-box",
                        }}
                      />
                    </div>

                    {/* Options for multiple choice and true/false */}
                    {(questionFormData.question_type === "multiple_choice" ||
                      questionFormData.question_type === "true_false") && (
                      <div style={{ marginBottom: "12px" }}>
                        <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "12px" }}>
                          Options *
                        </label>
                        {options.map((option, idx) => (
                          <div
                            key={idx}
                            style={{
                              display: "flex",
                              gap: "8px",
                              marginBottom: "8px",
                              alignItems: "center",
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={option.isCorrect}
                              onChange={(e) => {
                                const newOptions = [...options];
                                newOptions[idx].isCorrect = e.target.checked;
                                setOptions(newOptions);
                              }}
                              style={{ cursor: "pointer" }}
                              title="Mark as correct answer"
                            />
                            <input
                              type="text"
                              value={option.text}
                              onChange={(e) => {
                                const newOptions = [...options];
                                newOptions[idx].text = e.target.value;
                                setOptions(newOptions);
                              }}
                              style={{
                                flex: 1,
                                padding: "6px",
                                border: "1px solid #ddd",
                                borderRadius: "4px",
                                fontSize: "12px",
                              }}
                              placeholder={`Option ${idx + 1}`}
                            />
                            {questionFormData.question_type === "multiple_choice" && (
                              <button
                                onClick={() => {
                                  setOptions(options.filter((_, i) => i !== idx));
                                }}
                                style={{
                                  padding: "4px 8px",
                                  background: "#ffebee",
                                  color: "#d32f2f",
                                  border: "none",
                                  borderRadius: "4px",
                                  fontSize: "11px",
                                  cursor: "pointer",
                                }}
                              >
                                Remove
                              </button>
                            )}
                          </div>
                        ))}

                        {questionFormData.question_type === "multiple_choice" && (
                          <button
                            onClick={() => setOptions([...options, { text: "", isCorrect: false }])}
                            style={{
                              padding: "6px 12px",
                              background: "#e8f5e9",
                              color: "#2e7d32",
                              border: "1px solid #2e7d32",
                              borderRadius: "4px",
                              fontSize: "12px",
                              fontWeight: "600",
                              cursor: "pointer",
                              marginTop: "8px",
                            }}
                          >
                            + Add Option
                          </button>
                        )}
                      </div>
                    )}

                    {/* Form Buttons */}
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button
                        onClick={handleAddQuestion}
                        disabled={submitting}
                        style={{
                          flex: 1,
                          padding: "8px",
                          background: "#2e7d32",
                          color: "white",
                          border: "none",
                          borderRadius: "4px",
                          fontSize: "12px",
                          fontWeight: "600",
                          cursor: "pointer",
                        }}
                      >
                        {submitting ? "Adding..." : "Add Question"}
                      </button>
                      <button
                        onClick={() => setShowQuestionForm(false)}
                        style={{
                          flex: 1,
                          padding: "8px",
                          background: "#ddd",
                          color: "#333",
                          border: "none",
                          borderRadius: "4px",
                          fontSize: "12px",
                          fontWeight: "600",
                          cursor: "pointer",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Questions List */}
                {questions.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "24px",
                      color: "#999",
                      background: "#f5f5f5",
                      borderRadius: "8px",
                    }}
                  >
                    No questions yet
                  </div>
                ) : (
                  <div>
                    {questions.map((question, idx) => (
                      <div
                        key={question.id}
                        style={{
                          padding: "12px",
                          border: "1px solid #e0e0e0",
                          borderRadius: "8px",
                          marginBottom: "8px",
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
                          <div>
                            <div style={{ fontWeight: "600", fontSize: "13px" }}>
                              {getQuestionIcon(question.question_type)} Q{idx + 1}: {question.question_text?.substring(0, 60)}
                              {question.question_text && question.question_text.length > 60 ? "..." : ""}
                            </div>
                            <div style={{ fontSize: "11px", color: "#999", marginTop: "4px" }}>
                              {question.question_type} • {question.points} pts
                            </div>
                          </div>
                          <button
                            onClick={() => handleDeleteQuestion(question.id)}
                            disabled={submitting}
                            style={{
                              padding: "4px 8px",
                              background: "#ffebee",
                              color: "#d32f2f",
                              border: "none",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: "600",
                              cursor: "pointer",
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Close Button */}
                <button
                  onClick={() => setShowQuestions(false)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: "#f5f5f5",
                    color: "#333",
                    border: "1px solid #ddd",
                    borderRadius: "8px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                    marginTop: "16px",
                  }}
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ASSIGNMENTS TAB */}
      {activeTab === "assignments" && (
        <div>
          {/* Create Button */}
          <div style={{ marginBottom: "20px" }}>
            <button
              onClick={handleCreateAssignment}
              style={{
                padding: "10px 20px",
                background: "#6bb998",
                color: "white",
                border: "none",
                borderRadius: "6px",
                fontSize: "14px",
                fontWeight: "600",
                cursor: "pointer",
              }}
            >
              + Create Assignment
            </button>
          </div>

          {/* Assignment Form */}
          {showAssignmentForm && (
            <div
              style={{
                background: "#f9f9f9",
                padding: "20px",
                borderRadius: "12px",
                marginBottom: "20px",
                border: "1px solid #e0e0e0",
              }}
            >
              <h3 style={{ marginTop: 0 }}>
                {editingAssignment ? "✏️ Edit Assignment" : "📝 Create New Assignment"}
              </h3>

              {/* Title */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Assignment Title *
                </label>
                <input
                  type="text"
                  value={assignmentFormData.title}
                  onChange={(e) =>
                    setAssignmentFormData({ ...assignmentFormData, title: e.target.value })
                  }
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    boxSizing: "border-box",
                  }}
                  placeholder="Assignment title..."
                />
              </div>

              {/* Description */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Description
                </label>
                <textarea
                  value={assignmentFormData.description}
                  onChange={(e) =>
                    setAssignmentFormData({ ...assignmentFormData, description: e.target.value })
                  }
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    boxSizing: "border-box",
                    minHeight: "80px",
                    fontFamily: "inherit",
                  }}
                  placeholder="Assignment description..."
                />
              </div>

              {/* Instructions */}
              <div style={{ marginBottom: "16px" }}>
                <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                  Instructions *
                </label>
                <textarea
                  value={assignmentFormData.instructions}
                  onChange={(e) =>
                    setAssignmentFormData({ ...assignmentFormData, instructions: e.target.value })
                  }
                  style={{
                    width: "100%",
                    padding: "10px",
                    border: "1px solid #ddd",
                    borderRadius: "6px",
                    fontSize: "14px",
                    boxSizing: "border-box",
                    minHeight: "120px",
                    fontFamily: "inherit",
                  }}
                  placeholder="Detailed instructions..."
                />
              </div>

              {/* Grid for settings */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "16px" }}>
                {/* Due Date */}
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Due Date *
                  </label>
                  <input
                    type="datetime-local"
                    value={assignmentFormData.due_date}
                    onChange={(e) =>
                      setAssignmentFormData({ ...assignmentFormData, due_date: e.target.value })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {/* Points */}
                <div>
                  <label style={{ display: "block", marginBottom: "4px", fontWeight: "600", fontSize: "14px" }}>
                    Points
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={assignmentFormData.points}
                    onChange={(e) =>
                      setAssignmentFormData({
                        ...assignmentFormData,
                        points: parseInt(e.target.value) || 0,
                      })
                    }
                    style={{
                      width: "100%",
                      padding: "10px",
                      border: "1px solid #ddd",
                      borderRadius: "6px",
                      fontSize: "14px",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Buttons */}
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  onClick={handleSaveAssignment}
                  disabled={submitting}
                  style={{
                    padding: "10px 20px",
                    background: "#2e7d32",
                    color: "white",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  {submitting ? "Saving..." : "Save Assignment"}
                </button>
                <button
                  onClick={() => setShowAssignmentForm(false)}
                  style={{
                    padding: "10px 20px",
                    background: "#ddd",
                    color: "#333",
                    border: "none",
                    borderRadius: "6px",
                    fontSize: "14px",
                    fontWeight: "600",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Assignments List */}
          {loading && (
            <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
              Loading assignments...
            </div>
          )}

          {!loading && (
            <div>
              {assignments.length === 0 ? (
                <div
                  style={{
                    textAlign: "center",
                    padding: "40px",
                    color: "#999",
                    background: "#f9f9f9",
                    borderRadius: "8px",
                  }}
                >
                  No assignments yet. Create one to get started!
                </div>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "14px" }}>
                  <thead>
                    <tr style={{ background: "#f5f5f5", borderBottom: "1px solid #e0e0e0" }}>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Title
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Due Date
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "left", fontWeight: "600" }}>
                        Points
                      </th>
                      <th style={{ padding: "12px 16px", textAlign: "right", fontWeight: "600" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map((assignment) => {
                      const dueDate = new Date(assignment.due_date);
                      const isOverdue = dueDate < new Date();
                      return (
                        <tr key={assignment.id} style={{ borderBottom: "1px solid #e0e0e0" }}>
                          <td style={{ padding: "12px 16px" }}>
                            <strong>{assignment.title}</strong>
                            <div style={{ fontSize: "12px", color: "#999", marginTop: "4px" }}>
                              {assignment.description?.substring(0, 50)}
                              {assignment.description && assignment.description.length > 50 ? "..." : ""}
                            </div>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span
                              style={{
                                background: isOverdue ? "#ffebee" : "#e8f5e9",
                                color: isOverdue ? "#d32f2f" : "#2e7d32",
                                padding: "4px 8px",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "600",
                              }}
                            >
                              {dueDate.toLocaleDateString()} {dueDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px" }}>
                            <span style={{ background: "#f0f4c3", color: "#827717", padding: "4px 8px", borderRadius: "4px", fontSize: "12px", fontWeight: "600" }}>
                              {assignment.points} pts
                            </span>
                          </td>
                          <td style={{ padding: "12px 16px", textAlign: "right" }}>
                            <div style={{ display: "flex", gap: "6px", justifyContent: "flex-end" }}>
                              <button
                                onClick={() => handleEditAssignment(assignment)}
                                style={{
                                  padding: "6px 10px",
                                  background: "#fff3e0",
                                  color: "#f57c00",
                                  border: "none",
                                  borderRadius: "4px",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  cursor: "pointer",
                                }}
                              >
                                Edit
                              </button>
                              <button
                                onClick={() => handleDeleteAssignment(assignment.id)}
                                disabled={submitting}
                                style={{
                                  padding: "6px 10px",
                                  background: "#ffebee",
                                  color: "#d32f2f",
                                  border: "none",
                                  borderRadius: "4px",
                                  fontSize: "12px",
                                  fontWeight: "600",
                                  cursor: "pointer",
                                }}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
