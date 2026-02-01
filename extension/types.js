// Type definitions for Od Lagna AI Memory Chat

/**
 * @typedef {Object} EnhancedSeed
 * @property {string} url - Page URL
 * @property {string} title - Page title
 * @property {number} timestamp - Creation timestamp
 * @property {string} tag - User-defined tag
 * @property {Screenshot} screenshot - Screenshot data
 * @property {ContentData} content - Extracted content
 * @property {Embeddings} embeddings - Vector embeddings
 * @property {Metadata} metadata - Page metadata
 * @property {MediaItem[]} media - Media items found on page
 * @property {Interactions} interactions - User interaction data
 */

/**
 * @typedef {Object} Screenshot
 * @property {string} id - Screenshot ID
 * @property {string} thumbnail - Thumbnail data URL
 * @property {string} fullSize - Full size screenshot ID (stored separately)
 * @property {string} [ipfsHash] - IPFS hash if uploaded
 */

/**
 * @typedef {Object} ContentData
 * @property {string} text - Extracted text content
 * @property {string} summary - AI-generated summary
 * @property {Entity[]} entities - Extracted entities
 * @property {ContentType} contentType - Type of content
 * @property {number} wordCount - Word count
 */

/**
 * @typedef {'person'|'place'|'topic'|'product'|'organization'} EntityType
 */

/**
 * @typedef {Object} Entity
 * @property {EntityType} type - Entity type
 * @property {string} value - Entity value
 * @property {number} confidence - Confidence score (0-1)
 */

/**
 * @typedef {'article'|'video'|'product'|'social'|'documentation'|'other'} ContentType
 */

/**
 * @typedef {Object} Embeddings
 * @property {number[]} title - Title embedding vector
 * @property {number[]} content - Content embedding vector
 * @property {number[]} combined - Combined embedding vector
 */

/**
 * @typedef {Object} Metadata
 * @property {string} domain - Domain name
 * @property {string} [author] - Content author
 * @property {number} [publishDate] - Publish date timestamp
 * @property {number} [readingTime] - Estimated reading time in minutes
 * @property {string} language - Content language
 */

/**
 * @typedef {'image'|'video'|'audio'} MediaType
 */

/**
 * @typedef {Object} MediaItem
 * @property {MediaType} type - Media type
 * @property {string} url - Media URL
 * @property {string} [thumbnail] - Thumbnail URL
 * @property {string} [title] - Media title
 * @property {number} [duration] - Duration in seconds
 */

/**
 * @typedef {Object} Interactions
 * @property {number} viewCount - Number of times viewed
 * @property {number} lastViewed - Last view timestamp
 * @property {number} timeSpent - Total time spent in seconds
 * @property {number} scrollDepth - Scroll depth percentage (0-100)
 */

/**
 * @typedef {'user'|'assistant'} MessageRole
 */

/**
 * @typedef {Object} ChatMessage
 * @property {string} id - Message ID
 * @property {MessageRole} role - Message role
 * @property {string} content - Message content
 * @property {number} timestamp - Message timestamp
 * @property {SeedCitation[]} [citations] - Seed citations
 * @property {string[]} [relevantSeeds] - Relevant seed IDs
 */

/**
 * @typedef {Object} SeedCitation
 * @property {string} seedId - Seed ID
 * @property {string} title - Seed title
 * @property {string} url - Seed URL
 * @property {number} relevance - Relevance score (0-1)
 */

/**
 * @typedef {Object} VectorIndex
 * @property {string} seedId - Seed ID
 * @property {number[]} embedding - Embedding vector
 * @property {IndexMetadata} metadata - Index metadata
 */

/**
 * @typedef {Object} IndexMetadata
 * @property {number} timestamp - Index timestamp
 * @property {ContentType} contentType - Content type
 * @property {string} domain - Domain name
 */

/**
 * @typedef {Object} SearchOptions
 * @property {number} [limit] - Max results (default: 10)
 * @property {number} [threshold] - Similarity threshold (default: 0.7)
 * @property {TimeRange} [timeRange] - Time range filter
 * @property {ContentType[]} [contentTypes] - Content type filter
 * @property {string[]} [domains] - Domain filter
 */

/**
 * @typedef {Object} TimeRange
 * @property {number} start - Start timestamp
 * @property {number} end - End timestamp
 */

/**
 * @typedef {Object} SearchResult
 * @property {EnhancedSeed} seed - Matching seed
 * @property {number} score - Similarity score (0-1)
 * @property {string[]} matchedFields - Fields that matched
 */

/**
 * @typedef {Object} BrowsingPattern
 * @property {'topic'|'time'|'domain'|'sequence'} type - Pattern type
 * @property {string} description - Pattern description
 * @property {number} frequency - Pattern frequency
 * @property {string[]} seeds - Related seed IDs
 */

/**
 * @typedef {Object} Topic
 * @property {string} name - Topic name
 * @property {number} confidence - Confidence score (0-1)
 * @property {string[]} relatedSeeds - Related seed IDs
 */

/**
 * @typedef {'browsing'|'researching'|'shopping'|'learning'|'entertainment'} ActivityType
 */

/**
 * @typedef {Object} ActivityIntent
 * @property {ActivityType} type - Activity type
 * @property {number} confidence - Confidence score (0-1)
 * @property {string} [searchQuery] - Search query if from search engine
 */

/**
 * @typedef {Object} ActivityScrollData
 * @property {number} maxDepth - Maximum scroll depth percentage (0-100)
 * @property {ActivitySection[]} sections - Sections viewed
 */

/**
 * @typedef {Object} ActivitySection
 * @property {number} depth - Scroll depth percentage
 * @property {string} content - Content at this section
 * @property {number} timestamp - When this section was viewed
 * @property {number} [dwellTime] - Time spent on this section in ms
 */

/**
 * @typedef {Object} ActivityInteraction
 * @property {string} type - Interaction type (click, focus, input)
 * @property {string} target - Target element
 * @property {any} data - Additional data
 * @property {number} timestamp - Interaction timestamp
 */

/**
 * @typedef {Object} ActivityMediaRecord
 * @property {string} id - Media record ID
 * @property {MediaType} type - Media type (video, audio, podcast)
 * @property {string} title - Media title
 * @property {number} duration - Duration played in ms
 * @property {number} playedAt - Timestamp when played
 * @property {Object} metadata - Additional metadata
 */

/**
 * @typedef {Object} ActivityEngagement
 * @property {number} timeOnPage - Time spent on page in ms
 * @property {number} scrollDepth - Maximum scroll depth percentage
 * @property {number} interactionCount - Number of interactions
 * @property {Object} mediaConsumption - Media consumption data
 * @property {Object} readingPatterns - Reading pattern analysis
 * @property {ActivitySection[]} focusAreas - Areas where user spent significant time
 */

/**
 * @typedef {Object} ActivityTopicData
 * @property {string} text - Topic text
 * @property {string} type - Topic type (explicit, implicit)
 * @property {string} source - Topic source (heading, meta, ai)
 * @property {number} weight - Topic weight
 * @property {number} relevance - Relevance score
 */

/**
 * @typedef {Object} ActivitySummary
 * @property {string} text - Summary text
 * @property {Object} metadata - Summary metadata
 */

/**
 * @typedef {Object} ActivityRecord
 * @property {number} [id] - Activity ID (auto-generated)
 * @property {number} tabId - Browser tab ID
 * @property {string} url - Page URL
 * @property {string} title - Page title
 * @property {string} domain - Domain name
 * @property {number} startTime - Activity start timestamp
 * @property {number} endTime - Activity end timestamp
 * @property {number} duration - Duration in ms
 * @property {Object} content - Page content data
 * @property {ActivityScrollData} scrollData - Scroll tracking data
 * @property {ActivityInteraction[]} interactions - User interactions
 * @property {ActivityMediaRecord[]} media - Media consumed
 * @property {ActivityEngagement} engagement - Engagement metrics
 * @property {ActivityTopicData[]} topics - Extracted topics
 * @property {ActivityIntent} intent - Inferred intent
 * @property {ActivitySummary} summary - Generated summary
 * @property {Float32Array} [embedding] - Vector embedding for semantic search
 * @property {string} searchableText - Combined text for full-text search
 * @property {string[]} topicStrings - Topic strings for indexing
 * @property {string[]} mediaTitles - Media titles for indexing
 * @property {number} [seedId] - Related seed ID (foreign key)
 */

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {};
}
