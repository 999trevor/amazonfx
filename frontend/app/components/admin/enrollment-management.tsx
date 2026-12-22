import { useEffect, useState } from "react";
import { API_URL } from "../../lib/api";
import { authenticatedFetch as fetch } from "../../lib/auth-utils";

interface Enrollment {
  user_id: number;
  course_id: number;
  enrollment_status: "active" | "suspended" | "completed" | "dropped";
  payment_status: "free" | "pending" | "completed" | "failed";
  payment_amount: number;
  certificate_earned: boolean;
  certificate_url?: string;
  enrolled_at: string;
  user_name?: string;
  user_email?: string;
  progress_percent?: number;
}

interface User {
  id: number;
  name: string;
  email: string;
}

interface ViewType {
  id: "pending" | "active" | "completed" | "certificates";
  label: string;
  icon: string;
  count?: number;
}

const VIEWS: ViewType[] = [
  { id: "pending", label: "Pending Approval", icon: "⏳" },
  { id: "active", label: "Active Enrollments", icon: "✓" },
  { id: "completed", label: "Completed", icon: "🎓" },
  { id: "certificates", label: "Certificates Ready", icon: "🏆" },
];

export function EnrollmentManagement({ courseId }: { courseId?: number }) {
  const [activeView, setActiveView] = useState<"pending" | "active" | "completed" | "certificates">("pending");
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Modal states
  const [showEnrollmentDetail, setShowEnrollmentDetail] = useState(false);
  const [selectedEnrollment, setSelectedEnrollment] = useState<Enrollment | null>(null);
  const [paymentVerificationData, setPaymentVerificationData] = useState({
    transaction_id: "",
    amount_paid: 0,
    payment_method: "credit_card",
  });
  const [certificateForm, setCertificateForm] = useState({
    issue_date: new Date().toISOString().split("T")[0],
    expiry_date: "",
  });

  // Load enrollments
  useEffect(() => {
    loadEnrollments();
  }, [activeView, courseId]);

  const loadEnrollments = async () => {
    setLoading(true);
    try {
      let url = `${API_URL}/api/admin-enrollments`;

      if (activeView === "pending") {
        url = `${API_URL}/api/admin-enrollments/pending`;
      } else if (activeView === "certificates") {
        url = `${API_URL}/api/admin-enrollments/ready-for-certificates`;
      } else if (courseId) {
        // Only use courseId if provided
        url = `${API_URL}/api/admin-enrollments/course/${courseId}`;
      } else {
        // Default to all enrollments
        url = `${API_URL}/api/admin-enrollments`;
      }

      const response = await fetch(url, {
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json();
        
        let enrollmentList = data.enrollments || data.pending || [];
        
        // Filter by status for views other than pending
        if (activeView === "active") {
          enrollmentList = enrollmentList.filter(
            (e: Enrollment) => e.enrollment_status === "active"
          );
        } else if (activeView === "completed") {
          enrollmentList = enrollmentList.filter(
            (e: Enrollment) => e.enrollment_status === "completed"
          );
        }
        
        setEnrollments(enrollmentList);
      }
    } catch (error) {
      console.error("Failed to load enrollments:", error);
      showMessage("❌ Failed to load enrollments");
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (msg: string) => {
    setMessage(msg);
    setTimeout(() => setMessage(""), 3000);
  };

  // ENROLLMENT ACTIONS
  const handleApproveEnrollment = async (enrollment: Enrollment) => {
    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-enrollments/${enrollment.user_id}/course/${enrollment.course_id}/approve`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      if (response.ok) {
        showMessage("✅ Enrollment approved");
        loadEnrollments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to approve enrollment"}`);
      }
    } catch (error) {
      console.error("Error approving enrollment:", error);
      showMessage("❌ Error approving enrollment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRejectEnrollment = async (enrollment: Enrollment) => {
    if (!confirm("Are you sure you want to reject this enrollment?")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-enrollments/${enrollment.user_id}/course/${enrollment.course_id}/reject`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      if (response.ok) {
        showMessage("✅ Enrollment rejected");
        loadEnrollments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to reject enrollment"}`);
      }
    } catch (error) {
      console.error("Error rejecting enrollment:", error);
      showMessage("❌ Error rejecting enrollment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSuspendEnrollment = async (enrollment: Enrollment) => {
    if (!confirm("Suspend this enrollment? Student will lose access to the course.")) return;

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-enrollments/${enrollment.user_id}/course/${enrollment.course_id}/suspend`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        }
      );

      if (response.ok) {
        showMessage("✅ Enrollment suspended");
        loadEnrollments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to suspend enrollment"}`);
      }
    } catch (error) {
      console.error("Error suspending enrollment:", error);
      showMessage("❌ Error suspending enrollment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!selectedEnrollment) return;

    if (!paymentVerificationData.transaction_id.trim()) {
      showMessage("❌ Please enter transaction ID");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-enrollments/${selectedEnrollment.user_id}/course/${selectedEnrollment.course_id}/verify-payment`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(paymentVerificationData),
        }
      );

      if (response.ok) {
        showMessage("✅ Payment verified");
        setShowEnrollmentDetail(false);
        loadEnrollments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to verify payment"}`);
      }
    } catch (error) {
      console.error("Error verifying payment:", error);
      showMessage("❌ Error verifying payment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleIssueCertificate = async () => {
    if (!selectedEnrollment) return;

    if (!certificateForm.issue_date) {
      showMessage("❌ Please set issue date");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `${API_URL}/api/admin-enrollments/${selectedEnrollment.user_id}/course/${selectedEnrollment.course_id}/certificate`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(certificateForm),
        }
      );

      if (response.ok) {
        showMessage("✅ Certificate issued");
        setShowEnrollmentDetail(false);
        loadEnrollments();
      } else {
        const error = await response.json();
        showMessage(`❌ ${error.message || "Failed to issue certificate"}`);
      }
    } catch (error) {
      console.error("Error issuing certificate:", error);
      showMessage("❌ Error issuing certificate");
    } finally {
      setSubmitting(false);
    }
  };

  const handleViewDetails = (enrollment: Enrollment) => {
    setSelectedEnrollment(enrollment);
    setPaymentVerificationData({
      transaction_id: "",
      amount_paid: enrollment.payment_amount || 0,
      payment_method: "credit_card",
    });
    setCertificateForm({
      issue_date: new Date().toISOString().split("T")[0],
      expiry_date: "",
    });
    setShowEnrollmentDetail(true);
  };

  const getStatusBadge = (status: string, color: string) => {
    const colors: Record<string, { bg: string; text: string }> = {
      active: { bg: "#e8f5e9", text: "#2e7d32" },
      pending: { bg: "#fff3e0", text: "#f57c00" },
      completed: { bg: "#e3f2fd", text: "#1976d2" },
      suspended: { bg: "#ffebee", text: "#d32f2f" },
      free: { bg: "#f0f4c3", text: "#827717" },
      completed_payment: { bg: "#e8f5e9", text: "#2e7d32" },
      pending_payment: { bg: "#fff3e0", text: "#f57c00" },
    };
    const style = colors[color] || colors.pending;
    return (
      <span
        style={{
          display: "inline-block",
          padding: "4px 12px",
          borderRadius: "20px",
          fontSize: "12px",
          fontWeight: "600",
          backgroundColor: style.bg,
          color: style.text,
        }}
      >
        {status}
      </span>
    );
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
        <h2 style={{ margin: 0 }}>👥 Enrollment Management</h2>
      </div>

      {/* View Tabs */}
      <div
        style={{
          display: "flex",
          gap: "12px",
          marginBottom: "20px",
          borderBottom: "1px solid #e0e0e0",
          overflowX: "auto",
          paddingBottom: "12px",
        }}
      >
        {VIEWS.map((view) => (
          <button
            key={view.id}
            onClick={() => setActiveView(view.id)}
            style={{
              padding: "10px 16px",
              background: activeView === view.id ? "#6bb998" : "transparent",
              color: activeView === view.id ? "white" : "#666",
              border: "none",
              borderRadius: "6px",
              fontSize: "13px",
              fontWeight: "600",
              cursor: "pointer",
              whiteSpace: "nowrap",
              transition: "all 0.3s",
            }}
          >
            {view.icon} {view.label}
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

      {/* Loading */}
      {loading && (
        <div style={{ textAlign: "center", padding: "40px", color: "#999" }}>
          Loading enrollments...
        </div>
      )}

      {/* Enrollments List */}
      {!loading && (
        <div>
          {enrollments.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px",
                color: "#999",
                background: "#f9f9f9",
                borderRadius: "8px",
              }}
            >
              No enrollments in this view
            </div>
          ) : (
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: "14px",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#f5f5f5",
                    borderBottom: "1px solid #e0e0e0",
                  }}
                >
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Student Name
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Email
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Enrollment Status
                  </th>
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "left",
                      fontWeight: "600",
                    }}
                  >
                    Payment Status
                  </th>
                  {activeView !== "pending" && (
                    <th
                      style={{
                        padding: "12px 16px",
                        textAlign: "left",
                        fontWeight: "600",
                      }}
                    >
                      Progress
                    </th>
                  )}
                  <th
                    style={{
                      padding: "12px 16px",
                      textAlign: "right",
                      fontWeight: "600",
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {enrollments.map((enrollment) => (
                  <tr
                    key={`${enrollment.user_id}-${enrollment.course_id}`}
                    style={{ borderBottom: "1px solid #e0e0e0" }}
                  >
                    <td style={{ padding: "12px 16px" }}>
                      <strong>{enrollment.user_name || "Unknown"}</strong>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ fontSize: "13px", color: "#666" }}>
                        {enrollment.user_email || "No email"}
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {getStatusBadge(
                        enrollment.enrollment_status,
                        enrollment.enrollment_status
                      )}
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {getStatusBadge(
                        enrollment.payment_status === "free" ? "Free" : enrollment.payment_status,
                        enrollment.payment_status === "completed"
                          ? "completed_payment"
                          : "pending_payment"
                      )}
                    </td>
                    {activeView !== "pending" && (
                      <td style={{ padding: "12px 16px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <div
                            style={{
                              width: "60px",
                              height: "6px",
                              background: "#e0e0e0",
                              borderRadius: "3px",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                width: `${enrollment.progress_percent || 0}%`,
                                height: "100%",
                                background: "#6bb998",
                                transition: "width 0.3s",
                              }}
                            />
                          </div>
                          <span style={{ fontSize: "12px", color: "#666" }}>
                            {enrollment.progress_percent || 0}%
                          </span>
                        </div>
                      </td>
                    )}
                    <td
                      style={{
                        padding: "12px 16px",
                        textAlign: "right",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          gap: "6px",
                          justifyContent: "flex-end",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          onClick={() => handleViewDetails(enrollment)}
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
                          Details
                        </button>

                        {activeView === "pending" && (
                          <>
                            <button
                              onClick={() => handleApproveEnrollment(enrollment)}
                              disabled={submitting}
                              style={{
                                padding: "6px 10px",
                                background: "#e8f5e9",
                                color: "#2e7d32",
                                border: "none",
                                borderRadius: "4px",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer",
                              }}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleRejectEnrollment(enrollment)}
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
                              Reject
                            </button>
                          </>
                        )}

                        {(activeView === "active" || activeView === "completed") && (
                          <button
                            onClick={() => handleSuspendEnrollment(enrollment)}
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
                            Suspend
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Enrollment Details Modal */}
      {showEnrollmentDetail && selectedEnrollment && (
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
          onClick={() => setShowEnrollmentDetail(false)}
        >
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: "24px",
              maxWidth: "700px",
              maxHeight: "85vh",
              overflow: "auto",
              width: "90%",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0 }}>
              👤 Enrollment Details - {selectedEnrollment.user_name}
            </h3>

            {/* Student Info */}
            <div
              style={{
                background: "#f9f9f9",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              <div style={{ marginBottom: "12px" }}>
                <strong>Email:</strong> {selectedEnrollment.user_email}
              </div>
              <div style={{ marginBottom: "12px" }}>
                <strong>Enrollment Status:</strong>{" "}
                {getStatusBadge(
                  selectedEnrollment.enrollment_status,
                  selectedEnrollment.enrollment_status
                )}
              </div>
              <div style={{ marginBottom: "12px" }}>
                <strong>Payment Status:</strong>{" "}
                {getStatusBadge(
                  selectedEnrollment.payment_status === "free"
                    ? "Free"
                    : selectedEnrollment.payment_status,
                  selectedEnrollment.payment_status === "completed"
                    ? "completed_payment"
                    : "pending_payment"
                )}
              </div>
              <div style={{ marginBottom: "12px" }}>
                <strong>Progress:</strong> {selectedEnrollment.progress_percent || 0}%
              </div>
              <div>
                <strong>Certificate Status:</strong>{" "}
                {selectedEnrollment.certificate_earned ? (
                  <span
                    style={{
                      display: "inline-block",
                      background: "#e8f5e9",
                      color: "#2e7d32",
                      padding: "4px 12px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: "600",
                      marginLeft: "8px",
                    }}
                  >
                    ✓ Earned
                  </span>
                ) : (
                  <span
                    style={{
                      display: "inline-block",
                      background: "#fff3e0",
                      color: "#f57c00",
                      padding: "4px 12px",
                      borderRadius: "20px",
                      fontSize: "12px",
                      fontWeight: "600",
                      marginLeft: "8px",
                    }}
                  >
                    Not Yet
                  </span>
                )}
              </div>
            </div>

            {/* Payment Verification (for pending payments) */}
            {selectedEnrollment.payment_status === "pending" &&
              selectedEnrollment.payment_amount > 0 && (
                <div
                  style={{
                    background: "#fff3e0",
                    padding: "16px",
                    borderRadius: "8px",
                    marginBottom: "16px",
                    border: "1px solid #f57c00",
                  }}
                >
                  <h4 style={{ marginTop: 0, color: "#f57c00" }}>
                    💳 Verify Payment
                  </h4>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        display: "block",
                        marginBottom: "4px",
                        fontWeight: "600",
                        fontSize: "13px",
                      }}
                    >
                      Transaction ID *
                    </label>
                    <input
                      type="text"
                      value={paymentVerificationData.transaction_id}
                      onChange={(e) =>
                        setPaymentVerificationData({
                          ...paymentVerificationData,
                          transaction_id: e.target.value,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "13px",
                        boxSizing: "border-box",
                      }}
                      placeholder="e.g., TXN123456789"
                    />
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        display: "block",
                        marginBottom: "4px",
                        fontWeight: "600",
                        fontSize: "13px",
                      }}
                    >
                      Amount Paid ($)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paymentVerificationData.amount_paid}
                      onChange={(e) =>
                        setPaymentVerificationData({
                          ...paymentVerificationData,
                          amount_paid: parseFloat(e.target.value) || 0,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "13px",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        display: "block",
                        marginBottom: "4px",
                        fontWeight: "600",
                        fontSize: "13px",
                      }}
                    >
                      Payment Method
                    </label>
                    <select
                      value={paymentVerificationData.payment_method}
                      onChange={(e) =>
                        setPaymentVerificationData({
                          ...paymentVerificationData,
                          payment_method: e.target.value,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "13px",
                        boxSizing: "border-box",
                      }}
                    >
                      <option value="credit_card">Credit Card</option>
                      <option value="debit_card">Debit Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="paypal">PayPal</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <button
                    onClick={handleVerifyPayment}
                    disabled={submitting}
                    style={{
                      width: "100%",
                      padding: "10px",
                      background: "#f57c00",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "13px",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    {submitting ? "Verifying..." : "✓ Verify Payment"}
                  </button>
                </div>
              )}

            {/* Certificate Issuance (for completed enrollments) */}
            {selectedEnrollment.enrollment_status === "completed" &&
              !selectedEnrollment.certificate_earned && (
                <div
                  style={{
                    background: "#e8f5e9",
                    padding: "16px",
                    borderRadius: "8px",
                    marginBottom: "16px",
                    border: "1px solid #2e7d32",
                  }}
                >
                  <h4 style={{ marginTop: 0, color: "#2e7d32" }}>
                    🏆 Issue Certificate
                  </h4>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        display: "block",
                        marginBottom: "4px",
                        fontWeight: "600",
                        fontSize: "13px",
                      }}
                    >
                      Issue Date *
                    </label>
                    <input
                      type="date"
                      value={certificateForm.issue_date}
                      onChange={(e) =>
                        setCertificateForm({
                          ...certificateForm,
                          issue_date: e.target.value,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "13px",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div style={{ marginBottom: "12px" }}>
                    <label
                      style={{
                        display: "block",
                        marginBottom: "4px",
                        fontWeight: "600",
                        fontSize: "13px",
                      }}
                    >
                      Expiry Date (optional)
                    </label>
                    <input
                      type="date"
                      value={certificateForm.expiry_date}
                      onChange={(e) =>
                        setCertificateForm({
                          ...certificateForm,
                          expiry_date: e.target.value,
                        })
                      }
                      style={{
                        width: "100%",
                        padding: "8px",
                        border: "1px solid #ddd",
                        borderRadius: "6px",
                        fontSize: "13px",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <button
                    onClick={handleIssueCertificate}
                    disabled={submitting}
                    style={{
                      width: "100%",
                      padding: "10px",
                      background: "#2e7d32",
                      color: "white",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "13px",
                      fontWeight: "600",
                      cursor: "pointer",
                    }}
                  >
                    {submitting ? "Issuing..." : "🏆 Issue Certificate"}
                  </button>
                </div>
              )}

            {/* Certificate Already Earned */}
            {selectedEnrollment.certificate_earned && (
              <div
                style={{
                  background: "#e8f5e9",
                  padding: "16px",
                  borderRadius: "8px",
                  marginBottom: "16px",
                  border: "1px solid #2e7d32",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "24px", marginBottom: "8px" }}>🏆</div>
                <strong style={{ color: "#2e7d32" }}>Certificate Issued</strong>
                <div style={{ fontSize: "12px", color: "#666", marginTop: "4px" }}>
                  {selectedEnrollment.certificate_url && (
                    <a
                      href={selectedEnrollment.certificate_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: "#2e7d32", textDecoration: "underline" }}
                    >
                      View Certificate
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* Enrollment Timeline */}
            <div
              style={{
                background: "#f9f9f9",
                padding: "16px",
                borderRadius: "8px",
                marginBottom: "16px",
              }}
            >
              <h4 style={{ marginTop: 0 }}>📅 Timeline</h4>
              <div style={{ fontSize: "13px", color: "#666" }}>
                <strong>Enrolled:</strong>{" "}
                {new Date(selectedEnrollment.enrolled_at).toLocaleDateString()}
              </div>
            </div>

            {/* Close Button */}
            <button
              onClick={() => setShowEnrollmentDetail(false)}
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
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
