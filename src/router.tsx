import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

// Crea il router dell'app: l'elenco delle pagine arriva dal file generato routeTree.gen.ts.
export const getRouter = () =>
  createRouter({
    routeTree,
    basepath: import.meta.env.BASE_URL,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });
