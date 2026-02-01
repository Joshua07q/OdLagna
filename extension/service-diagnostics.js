// Service Diagnostics and Initialization Tracker
// Provides centralized logging and health checking for all services

class ServiceDiagnostics {
  constructor() {
    this.services = new Map();
    this.initStartTime = Date.now();
    this.errors = [];
  }

  /**
   * Register a service for tracking
   */
  registerService(name) {
    this.services.set(name, {
      name,
      status: 'not_started',
      startTime: null,
      endTime: null,
      duration: null,
      error: null,
      dependencies: [],
      initialized: false
    });
  }

  /**
   * Mark service initialization as started
   */
  startInit(name) {
    const service = this.services.get(name);
    if (service) {
      service.status = 'initializing';
      service.startTime = Date.now();
      console.log(`[Diagnostics] 🔄 ${name} initialization started`);
    }
  }

  /**
   * Mark service initialization as complete
   */
  completeInit(name, details = {}) {
    const service = this.services.get(name);
    if (service) {
      service.status = 'initialized';
      service.endTime = Date.now();
      service.duration = service.endTime - service.startTime;
      service.initialized = true;
      service.details = details;
      console.log(`[Diagnostics] ✅ ${name} initialized successfully (${service.duration}ms)`, details);
    }
  }

  /**
   * Mark service initialization as failed
   */
  failInit(name, error, suggestion = null) {
    const service = this.services.get(name);
    if (service) {
      service.status = 'failed';
      service.endTime = Date.now();
      service.duration = service.endTime - service.startTime;
      service.error = {
        message: error.message,
        stack: error.stack,
        suggestion
      };
      service.initialized = false;
      
      this.errors.push({
        service: name,
        error: error.message,
        suggestion,
        timestamp: Date.now()
      });
      
      console.error(`[Diagnostics] ❌ ${name} initialization failed:`, error.message);
      if (suggestion) {
        console.warn(`[Diagnostics] 💡 Suggestion: ${suggestion}`);
      }
    }
  }

  /**
   * Add dependency information
   */
  addDependency(serviceName, dependencyName) {
    const service = this.services.get(serviceName);
    if (service) {
      service.dependencies.push(dependencyName);
    }
  }

  /**
   * Check if a service is initialized
   */
  isInitialized(name) {
    const service = this.services.get(name);
    return service ? service.initialized : false;
  }

  /**
   * Get service status
   */
  getStatus(name) {
    const service = this.services.get(name);
    return service ? service.status : 'unknown';
  }

  /**
   * Get full diagnostic report
   */
  getReport() {
    const totalDuration = Date.now() - this.initStartTime;
    const services = Array.from(this.services.values());
    
    const report = {
      totalDuration,
      totalServices: services.length,
      initialized: services.filter(s => s.initialized).length,
      failed: services.filter(s => s.status === 'failed').length,
      services: services.map(s => ({
        name: s.name,
        status: s.status,
        duration: s.duration,
        error: s.error,
        dependencies: s.dependencies,
        details: s.details
      })),
      errors: this.errors
    };
    
    return report;
  }

  /**
   * Print diagnostic summary to console
   */
  printSummary() {
    const report = this.getReport();
    
    console.log('\n' + '='.repeat(60));
    console.log('📊 SERVICE INITIALIZATION SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total Duration: ${report.totalDuration}ms`);
    console.log(`Services: ${report.initialized}/${report.totalServices} initialized`);
    
    if (report.failed > 0) {
      console.log(`⚠️  Failed Services: ${report.failed}`);
    }
    
    console.log('\nService Status:');
    report.services.forEach(service => {
      const icon = service.status === 'initialized' ? '✅' : 
                   service.status === 'failed' ? '❌' : 
                   service.status === 'initializing' ? '🔄' : '⏸️';
      
      console.log(`  ${icon} ${service.name}: ${service.status} ${service.duration ? `(${service.duration}ms)` : ''}`);
      
      if (service.error) {
        console.log(`     Error: ${service.error.message}`);
        if (service.error.suggestion) {
          console.log(`     💡 ${service.error.suggestion}`);
        }
      }
      
      if (service.dependencies.length > 0) {
        console.log(`     Dependencies: ${service.dependencies.join(', ')}`);
      }
    });
    
    if (report.errors.length > 0) {
      console.log('\n⚠️  ERRORS ENCOUNTERED:');
      report.errors.forEach((err, i) => {
        console.log(`  ${i + 1}. [${err.service}] ${err.error}`);
        if (err.suggestion) {
          console.log(`     💡 ${err.suggestion}`);
        }
      });
    }
    
    console.log('='.repeat(60) + '\n');
  }

  /**
   * Check service health
   */
  checkHealth() {
    const report = this.getReport();
    const health = {
      healthy: report.failed === 0,
      status: report.failed === 0 ? 'healthy' : 'degraded',
      message: report.failed === 0 
        ? 'All services initialized successfully' 
        : `${report.failed} service(s) failed to initialize`,
      details: report
    };
    
    return health;
  }
}

// Create singleton instance
const diagnostics = new ServiceDiagnostics();

// Export for use in other modules
if (typeof self !== 'undefined') {
  self.ServiceDiagnostics = diagnostics;
}
if (typeof window !== 'undefined') {
  window.ServiceDiagnostics = diagnostics;
}
