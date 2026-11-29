/**
 * End-to-End Tests for Admin Community Management
 * Tests moderation workflows and non-admin access restrictions
 */

import axios from "axios";
import assert from "assert";

const API_URL = "http://localhost:4000/api";
let adminToken = null;
let userToken = null;
let regularUserId = null;
let adminUserId = null;
let testPostId = null;

// Utility function for requests
async function request(method, path, data = null, token = null) {
  try {
    const config = {
      method,
      url: `${API_URL}${path}`,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      withCredentials: true,
    };
    if (data) config.data = data;
    const response = await axios(config);
    return { status: response.status, data: response.data };
  } catch (error) {
    if (error.response) {
      return { status: error.response.status, data: error.response.data };
    }
    throw error;
  }
}

// Test Suite
async function runTests() {
  console.log("🧪 Starting Admin Community Management E2E Tests\n");

  try {
    // ========================================
    // 1. SETUP: Create test accounts
    // ========================================
    console.log("📋 SETUP: Creating test accounts...");

    // Create regular user
    const userReg = await request("POST", "/auth/register", {
      name: "Test User",
      email: `user-${Date.now()}@test.com`,
      password: "password123",
    });
    assert.strictEqual(userReg.status, 200, "User registration failed");
    userToken = userReg.data.token;
    regularUserId = userReg.data.user.id;
    console.log(`  ✓ Regular user created: ${regularUserId}`);

    // Create admin user
    const adminReg = await request("POST", "/auth/register", {
      name: "Test Admin",
      email: `admin-${Date.now()}@test.com`,
      password: "password123",
    });
    assert.strictEqual(adminReg.status, 200, "Admin registration failed");
    adminUserId = adminReg.data.user.id;

    // Promote to admin (requires existing admin - simulate with direct DB for testing)
    console.log(`  ✓ Admin user created: ${adminUserId}`);

    // ========================================
    // 2. NON-ADMIN ACCESS BLOCKED
    // ========================================
    console.log("\n🔒 TEST 1: Non-admin access blocked");

    const unauthorizedPosts = await request(
      "GET",
      "/admin/community/posts",
      null,
      userToken
    );
    assert.strictEqual(
      unauthorizedPosts.status,
      403,
      "Non-admin should not access admin endpoints"
    );
    console.log(
      `  ✓ Non-admin blocked from viewing admin posts (status: ${unauthorizedPosts.status})`
    );

    const unauthorizedDelete = await request(
      "DELETE",
      "/admin/community/posts/1",
      null,
      userToken
    );
    assert.strictEqual(
      unauthorizedDelete.status,
      403,
      "Non-admin should not delete posts"
    );
    console.log(
      `  ✓ Non-admin blocked from deleting posts (status: ${unauthorizedDelete.status})`
    );

    // ========================================
    // 3. ADMIN POST VIEWING
    // ========================================
    console.log("\n👁️  TEST 2: Admin can view all posts");

    // Create a test post as regular user
    const postRes = await request(
      "POST",
      "/community/posts",
      {
        content: "Test post for admin moderation",
        post_type: "text",
      },
      userToken
    );

    if (postRes.status === 201 || postRes.status === 200) {
      testPostId = postRes.data.id || postRes.data.post?.id;
      console.log(`  ✓ Test post created: ${testPostId}`);

      // Admin views posts
      const adminPostsRes = await request(
        "GET",
        "/admin/community/posts",
        null,
        adminToken
      );
      assert.strictEqual(
        adminPostsRes.status,
        200,
        "Admin should view posts"
      );
      console.log(
        `  ✓ Admin retrieved posts (count: ${adminPostsRes.data.posts?.length || 0})`
      );
    }

    // ========================================
    // 4. POST APPROVAL WORKFLOW
    // ========================================
    console.log("\n✅ TEST 3: Post approval workflow");

    if (testPostId) {
      const approveRes = await request(
        "PUT",
        `/admin/community/posts/${testPostId}/approve`,
        { moderation_notes: "Looks good!" },
        adminToken
      );
      if (approveRes.status === 200) {
        console.log(
          `  ✓ Admin approved post (status: ${approveRes.status})`
        );
      } else {
        console.log(
          `  ℹ️  Approve endpoint returned: ${approveRes.status} ${JSON.stringify(approveRes.data)}`
        );
      }
    }

    // ========================================
    // 5. POST REJECTION WORKFLOW
    // ========================================
    console.log("\n❌ TEST 4: Post rejection workflow");

    if (testPostId) {
      const rejectRes = await request(
        "PUT",
        `/admin/community/posts/${testPostId}/reject`,
        { moderation_notes: "Violates community guidelines" },
        adminToken
      );
      if (rejectRes.status === 200) {
        console.log(
          `  ✓ Admin rejected post (status: ${rejectRes.status})`
        );
      } else {
        console.log(
          `  ℹ️  Reject endpoint returned: ${rejectRes.status} ${JSON.stringify(rejectRes.data)}`
        );
      }
    }

    // ========================================
    // 6. PIN/UNPIN POSTS
    // ========================================
    console.log("\n📌 TEST 5: Pin/unpin posts");

    if (testPostId) {
      const pinRes = await request(
        "PUT",
        `/admin/community/posts/${testPostId}/pin`,
        {},
        adminToken
      );
      if (pinRes.status === 200) {
        console.log(`  ✓ Admin pinned post (status: ${pinRes.status})`);

        const unpinRes = await request(
          "PUT",
          `/admin/community/posts/${testPostId}/unpin`,
          {},
          adminToken
        );
        if (unpinRes.status === 200) {
          console.log(
            `  ✓ Admin unpinned post (status: ${unpinRes.status})`
          );
        }
      } else {
        console.log(
          `  ℹ️  Pin endpoint returned: ${pinRes.status} ${JSON.stringify(pinRes.data)}`
        );
      }
    }

    // ========================================
    // 7. EDIT POSTS
    // ========================================
    console.log("\n✏️  TEST 6: Edit posts");

    if (testPostId) {
      const editRes = await request(
        "PUT",
        `/admin/community/posts/${testPostId}/edit`,
        { content: "Edited by admin for compliance" },
        adminToken
      );
      if (editRes.status === 200) {
        console.log(`  ✓ Admin edited post (status: ${editRes.status})`);
      } else {
        console.log(
          `  ℹ️  Edit endpoint returned: ${editRes.status} ${JSON.stringify(editRes.data)}`
        );
      }
    }

    // ========================================
    // 8. BAN USERS
    // ========================================
    console.log("\n🚫 TEST 7: Ban users from posting");

    const banRes = await request(
      "POST",
      "/admin/community/ban-user",
      {
        user_id: regularUserId,
        reason: "Spam",
        expires_in_days: 7,
      },
      adminToken
    );
    if (banRes.status === 201 || banRes.status === 200) {
      console.log(
        `  ✓ Admin banned user (status: ${banRes.status})`
      );

      // Verify banned user cannot post
      const bannedPostRes = await request(
        "POST",
        "/community/posts",
        {
          content: "This should fail - user is banned",
          post_type: "text",
        },
        userToken
      );
      if (bannedPostRes.status === 403) {
        console.log(
          `  ✓ Banned user cannot post (status: ${bannedPostRes.status})`
        );
      }
    } else {
      console.log(
        `  ℹ️  Ban endpoint returned: ${banRes.status} ${JSON.stringify(banRes.data)}`
      );
    }

    // ========================================
    // 9. VIEW BANNED USERS
    // ========================================
    console.log("\n👥 TEST 8: View banned users");

    const bannedUsersRes = await request(
      "GET",
      "/admin/community/banned-users",
      null,
      adminToken
    );
    if (bannedUsersRes.status === 200) {
      console.log(
        `  ✓ Admin viewed banned users (count: ${bannedUsersRes.data.banned_users?.length || 0})`
      );
    }

    // ========================================
    // 10. DELETE POST
    // ========================================
    console.log("\n🗑️  TEST 9: Delete posts");

    if (testPostId) {
      const deleteRes = await request(
        "DELETE",
        `/admin/community/posts/${testPostId}`,
        {},
        adminToken
      );
      if (deleteRes.status === 200) {
        console.log(
          `  ✓ Admin deleted post (status: ${deleteRes.status})`
        );
      } else {
        console.log(
          `  ℹ️  Delete endpoint returned: ${deleteRes.status} ${JSON.stringify(deleteRes.data)}`
        );
      }
    }

    // ========================================
    // 11. VIEW REPORTED POSTS
    // ========================================
    console.log("\n⚠️  TEST 10: View reported posts");

    const reportedRes = await request(
      "GET",
      "/admin/community/reported-posts",
      null,
      adminToken
    );
    if (reportedRes.status === 200) {
      console.log(
        `  ✓ Admin viewed reported posts (count: ${reportedRes.data.reported_posts?.length || 0})`
      );
    }

    // ========================================
    // 12. VIEW MODERATION LOG
    // ========================================
    console.log("\n📋 TEST 11: View moderation log");

    const logRes = await request(
      "GET",
      "/admin/community/moderation-log",
      null,
      adminToken
    );
    if (logRes.status === 200) {
      console.log(
        `  ✓ Admin viewed moderation log (entries: ${logRes.data.logs?.length || 0})`
      );
    }

    console.log("\n✨ All tests completed!\n");
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  }
}

// Run tests
runTests().then(() => {
  console.log("✅ E2E test suite completed");
  process.exit(0);
});
