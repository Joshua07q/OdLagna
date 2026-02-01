// Analytics - Track user behavior and seed statistics

class Analytics {
  constructor() {
    this.events = [];
    this.maxEvents = 1000;
  }

  // Track an event
  track(eventName, data = {}) {
    const event = {
      name: eventName,
      data,
      timestamp: Date.now()
    };

    this.events.push(event);

    // Keep only recent events
    if (this.events.length > this.maxEvents) {
      this.events = this.events.slice(-this.maxEvents);
    }

    // Save to storage
    this.saveEvents();
  }

  // Save events to storage
  async saveEvents() {
    try {
      await chrome.storage.local.set({ 
        odlagnaAnalytics: this.events 
      });
    } catch (err) {
      console.error('Failed to save analytics:', err);
    }
  }

  // Load events from storage
  async loadEvents() {
    try {
      const result = await chrome.storage.local.get(['odlagnaAnalytics']);
      this.events = result.odlagnaAnalytics || [];
    } catch (err) {
      console.error('Failed to load analytics:', err);
    }
  }

  // Get statistics
  getStats() {
    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const week = 7 * day;
    const month = 30 * day;

    const todayEvents = this.events.filter(e => now - e.timestamp < day);
    const weekEvents = this.events.filter(e => now - e.timestamp < week);
    const monthEvents = this.events.filter(e => now - e.timestamp < month);

    return {
      total: this.events.length,
      today: todayEvents.length,
      week: weekEvents.length,
      month: monthEvents.length,
      byType: this.groupByType(this.events),
      todayByType: this.groupByType(todayEvents),
      weekByType: this.groupByType(weekEvents)
    };
  }

  // Group events by type
  groupByType(events) {
    const grouped = {};
    events.forEach(event => {
      grouped[event.name] = (grouped[event.name] || 0) + 1;
    });
    return grouped;
  }

  // Get most used features
  getMostUsedFeatures(limit = 5) {
    const byType = this.groupByType(this.events);
    return Object.entries(byType)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([name, count]) => ({ name, count }));
  }

  // Get activity timeline
  getActivityTimeline(days = 7) {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const timeline = [];

    for (let i = days - 1; i >= 0; i--) {
      const dayStart = now - (i * dayMs);
      const dayEnd = dayStart + dayMs;
      const dayEvents = this.events.filter(e => 
        e.timestamp >= dayStart && e.timestamp < dayEnd
      );

      timeline.push({
        date: new Date(dayStart).toLocaleDateString(),
        count: dayEvents.length,
        events: this.groupByType(dayEvents)
      });
    }

    return timeline;
  }

  // Clear analytics data
  async clear() {
    this.events = [];
    await chrome.storage.local.remove(['odlagnaAnalytics']);
  }
}

// Export singleton instance
window.Analytics = new Analytics();
