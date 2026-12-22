/**
 * Tools Index
 * Side-effect imports register all tools into the registry.
 */

// Import all tools (side-effect registration)
import './web-search.tool'
import './note-search.tool'
import './note-crud.tool'
import './web-scrape.tool'
import './url-fetch.tool'
import './memory.tool'
import './excalidraw.tool'
import './slides.tool'
import './document-search.tool'
import './task-extract.tool'
import './chart.tool'

// Re-export registry
export { toolRegistry } from './registry'
