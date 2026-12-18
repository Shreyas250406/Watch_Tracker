export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Watch Tracker AI Add-Only API',
      version: '1.0.0',
      description:
        'Add-only API for ChatGPT and Gemini to inspect existing folders and add movies or webseries episode checklists into folders in the user Watch Tracker. Cannot mark watched or delete items.',
    },
    servers: [{ url: serverUrl }],
    paths: {
      '/api/ai/folders': {
        get: {
          operationId: 'listExistingFolders',
          summary: 'List existing watchlist folders and nested subfolder paths',
          description:
            'Call this first before adding items so you reuse an existing folder name/path instead of creating duplicate variations.',
          responses: {
            '200': {
              description: 'Existing folders and their paths.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      folders: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            name: { type: 'string' },
                            path: { type: 'string' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      '/api/ai/movies': {
        post: {
          operationId: 'addMoviesToWatchlist',
          summary: 'Add movies or webseries episode checklists to folders (add-only)',
          'x-openai-isConsequential': false,
          description:
            'Creates the target folder/subfolder only if it does not already exist and adds each movie or webseries episode with its poster imageUrl as a pending checklist item. For webseries, use a nested subfolder path like "<ParentFolder>/<SeriesName>" and episode-numbered names like "Ep 1 - <Episode Name>".',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['movies'],
                  properties: {
                    folder: {
                      type: 'string',
                      description: 'Default folder path (supports nested subfolders with "/", e.g. "Marvel" or "Marvel/WandaVision"). Defaults to "General".',
                      example: 'Marvel',
                    },
                    movies: {
                      type: 'array',
                      description: 'Checklist of movies or webseries episodes to add.',
                      items: {
                        type: 'object',
                        required: ['name', 'type', 'imageUrl'],
                        properties: {
                          name: {
                            type: 'string',
                            description: 'Movie title, or episode title prefixed with episode number for webseries (e.g. "Ep 1 - Filmed Before a Live Studio Audience").',
                            example: 'Iron Man',
                          },
                          folder: {
                            type: 'string',
                            description: 'Folder or nested subfolder path (e.g. "Marvel/WandaVision" for a webseries inside Marvel).',
                            example: 'Marvel/WandaVision',
                          },
                          type: {
                            type: 'string',
                            enum: ['movie', 'webseries'],
                            description: 'Use "movie" for films and "webseries" for TV/webseries episodes.',
                          },
                          imageUrl: {
                            type: 'string',
                            description: 'Required HTTPS poster image URL OR movie/series webpage URL (e.g., https://www.imdb.com/title/tt0371746/, TMDB, or Wikipedia link).',
                            example: 'https://www.imdb.com/title/tt0371746/',
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '201': {
              description: 'Movies/webseries added to the pending watchlist checklist.',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      addedCount: { type: 'integer' },
                      skippedCount: { type: 'integer' },
                      added: { type: 'array', items: { type: 'object' } },
                      skipped: { type: 'array', items: { type: 'object' } },
                      stats: {
                        type: 'object',
                        properties: {
                          total: { type: 'integer' },
                          completed: { type: 'integer' },
                          pending: { type: 'integer' },
                          percentage: { type: 'number' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}
