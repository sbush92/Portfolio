-- Schema for the blog_posts table read by GET /blog.
-- Used by the integration tests (backend/test-int). The repo has no record of
-- the production table: check these columns against it before relying on them.
-- Spec: docs/specs/test-pyramid.md
CREATE TABLE IF NOT EXISTS blog_posts (
  id serial PRIMARY KEY,
  title text NOT NULL,
  content text NOT NULL
);
