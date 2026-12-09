const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const posts = require("./fixtures/blog-posts.json");

describe("test-pyramid", () => {
  it("AC-8: blog-posts.json has 13 posts with unique ids and non-empty text", () => {
    assert.ok(Array.isArray(posts), "fixture must be an array");
    assert.equal(posts.length, 13);
    assert.equal(
      new Set(posts.map((post) => post.id)).size,
      13,
      "ids must be unique",
    );
    for (const [index, post] of posts.entries()) {
      for (const field of ["title", "content"]) {
        assert.ok(
          typeof post[field] === "string" && post[field].trim() !== "",
          `post ${index}: ${field} must be a non-empty string`,
        );
      }
    }
  });
});
