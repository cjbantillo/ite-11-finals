"use client";
import { useEffect } from "react";
import { enhanceTopic } from "@/lib/guide/math.js";
import { bootPlots } from "@/lib/guide/plot.js";
import { initQuizzes } from "@/lib/guide/quiz.js";

/** Renders the $math$, step-through examples, graphs and quizzes inside a topic page's HTML. */
export default function TopicEnhancer({ target }: { target: string }) {
  useEffect(() => {
    const root = document.getElementById(target);
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    enhanceTopic(root);
    bootPlots(root);
    initQuizzes(root);
  }, [target]);
  return null;
}
