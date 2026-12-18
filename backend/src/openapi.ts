export function buildOpenApiSpec(serverUrl: string) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'Watch Tracker AI Add-Only API',
      version: '1.0.0',
      description:
        'Add-only API for ChatGPT and Gemini to add movies or webseries checklists into folders in the user Watch Tracker. Cannot mark watched or delete items.',
    },
    servers: [{ url: serverUrl }],
    paths: {
      '/api/ai/movies': {
        post: {
          operationId: 'addMoviesToWatchlist',
          summary: 'Add one or more movies or webseries to a watchlist folder (add-only)',
          description:
            'Creates the target folder if it does not already exist and adds the specified movie(s) or webseries as pending checklist items.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    folder: {
                      type: 'string',
                      description: 'Folder path (supports nested paths with "/", e.g. "Marvel/Phase 1" or "Anime"). Defaults to "General".',
                      example: 'Marvel/Phase 1',
                    },
                    name: {
                      type: 'string',
                      description: 'Single movie or webseries title (use this OR movies/items array).',
                      example: 'Iron Man',
                    },
                    type: {
                      type: 'string',
                      enum: ['movie', 'webseries'],
                      default: 'movie',
                      description: 'Whether the item is a movie or a webseries.',
                    },
                    imageUrl: {
                      type: 'string',
                      description: 'Optional poster image URL.',
                    },
                    movies: {
                      type: 'array',
                      description: 'Checklist of movie titles or objects to add into the folder.',
                      items: {
                        oneOf: [
                          { type: 'string', example: 'Iron Man' },
                          {
                            type: 'object',
                            required: ['name'],
                            properties: {
                              name: { type: 'string', example: 'Loki' },
                              folder: { type: 'string', example: 'Marvel' },
                              type: { type: 'string', enum: ['movie', 'webseries'] },
                              imageUrl: { type: 'string' },
                            },
                          },
                        ],
                      },
                    },
                    items: {
                      type: 'array',
                      description: 'Alias for movies checklist array.',
                      items: {
                        type: 'object',
                        required: ['name'],
                        properties: {
                          name: { type: 'string' },
                          folder: { type: 'string' },
                          type: { type: 'string', enum: ['movie', 'webseries'] },
                          imageUrl: { type: 'string' },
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
