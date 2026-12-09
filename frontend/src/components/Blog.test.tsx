import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import posts from "../../../test-support/fixtures/blog-posts.json";
import Blog from "./Blog";

function renderBlogAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/blog" element={<Blog />} />
      </Routes>
    </MemoryRouter>,
  );
}

const titles = () =>
  screen.queryAllByRole("heading", { level: 5 }).map((h) => h.textContent);

describe("test-pyramid", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => posts }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("AC-1: /blog shows the first 6 posts and page buttons 1-3", async () => {
    renderBlogAt("/blog");
    await screen.findByText("Post 1");
    expect(titles()).toEqual([
      "Post 1",
      "Post 2",
      "Post 3",
      "Post 4",
      "Post 5",
      "Post 6",
    ]);
    const nav = screen.getByRole("navigation", { name: "Blog pages" });
    const buttons = Array.from(nav.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["1", "2", "3"]);
    expect(buttons[0].getAttribute("aria-current")).toBe("page");
  });

  it("AC-2: ?page=3 shows Post 13 only", async () => {
    renderBlogAt("/blog?page=3");
    await screen.findByText("Post 13");
    expect(titles()).toEqual(["Post 13"]);
  });

  it("AC-2: ?page=99 clamps to the last page", async () => {
    renderBlogAt("/blog?page=99");
    await screen.findByText("Post 13");
    expect(titles()).toEqual(["Post 13"]);
  });

  it("AC-2: ?page=abc falls back to page 1", async () => {
    renderBlogAt("/blog?page=abc");
    await screen.findByText("Post 1");
    expect(titles()).toHaveLength(6);
    expect(titles()[0]).toBe("Post 1");
  });

  it("AC-3: a failed request shows the error and no page buttons", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("boom")));
    renderBlogAt("/blog");
    await screen.findByText("Error loading blog posts: boom");
    expect(screen.queryByRole("navigation", { name: "Blog pages" })).toBeNull();
  });
});
