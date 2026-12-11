(function () {
  "use strict";

  var categoryNames = {
    linux: "Linux",
    "git-github": "Git & GitHub",
    docker: "Docker",
    kubernetes: "Kubernetes",
    jenkins: "Jenkins",
    terraform: "Terraform",
    ansible: "Ansible",
    aws: "AWS",
    gcp: "GCP",
    azure: "Azure",
    monitoring: "Monitoring",
    "devops-roadmap": "DevOps Roadmaps",
    "interview-questions": "Interview Preparation"
  };
  var categoryIcons = {
    linux: "⌘", "git-github": "⑂", docker: "◈", kubernetes: "⎈",
    jenkins: "◉", terraform: "▧", ansible: "✣", aws: "☁",
    gcp: "☁", azure: "◩", monitoring: "◌",
    "devops-roadmap": "⌁", "interview-questions": "✎"
  };
  var categories = Object.keys(categoryNames);
  var resources = [];
  var selectedCategory = "";
  var searchTerm = "";
  var selectedType = "";

  var categoryList = document.getElementById("category-list");
  var latestGrid = document.getElementById("latest-grid");
  var allGrid = document.getElementById("resource-grid");
  var typeFilter = document.getElementById("type-filter");
  var searchInput = document.getElementById("search-input");
  var count = document.getElementById("resource-count");
  var countLabel = document.getElementById("resource-count-label");
  var activeFilter = document.getElementById("active-filter");
  var resourceEmpty = document.getElementById("resource-empty");
  var latestEmpty = document.getElementById("latest-empty");
  var loadError = document.getElementById("load-error");

  function humanizeCategory(category) {
    if (categoryNames[category]) return categoryNames[category];
    return String(category || "").replace(/[-_]+/g, " ").replace(/\b\w/g, function (letter) {
      return letter.toUpperCase();
    });
  }

  function isSafeResourceUrl(value) {
    if (typeof value !== "string" || value.indexOf("resources/") !== 0 || value.indexOf("\\") !== -1) return false;
    var segments = value.split("/");
    if (segments.length < 3 || segments.some(function (segment) {
      return !segment || segment === "." || segment === "..";
    })) return false;
    try {
      return segments.slice(1).every(function (segment) {
        var decoded = decodeURIComponent(segment);
        return decoded !== "." && decoded !== ".." &&
          decoded.indexOf("/") === -1 && decoded.indexOf("\\") === -1;
      });
    } catch (error) {
      return false;
    }
  }

  function normalizedExtension(resource) {
    return String(resource.extension || "").replace(/^\./, "").toLowerCase();
  }

  function canPreview(resource) {
    return ["pdf", "txt", "md", "yaml", "yml", "json", "sh", "bash"].indexOf(normalizedExtension(resource)) !== -1;
  }

  function formatSize(bytes) {
    var size = Number(bytes);
    if (!Number.isFinite(size) || size < 0) return "Size unavailable";
    if (size < 1024) return size + " B";
    var units = ["KB", "MB", "GB", "TB"];
    var unitIndex = -1;
    do {
      size /= 1024;
      unitIndex += 1;
    } while (size >= 1024 && unitIndex < units.length - 1);
    return size.toFixed(size < 10 ? 1 : 0) + " " + units[unitIndex];
  }

  function formatDate(value) {
    var date = new Date(value + "T00:00:00");
    if (!value || Number.isNaN(date.getTime())) return "Date unavailable";
    return new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" }).format(date);
  }

  function createCard(resource) {
    var article = document.createElement("article");
    article.className = "resource-card";

    var top = document.createElement("div");
    top.className = "card-top";
    var icon = document.createElement("span");
    icon.className = "file-icon";
    icon.dataset.ext = normalizedExtension(resource);
    icon.textContent = normalizedExtension(resource) || "FILE";
    icon.setAttribute("aria-label", normalizedExtension(resource) + " file");
    var badge = document.createElement("span");
    badge.className = "category-badge";
    badge.textContent = humanizeCategory(resource.category);
    top.append(icon, badge);

    var title = document.createElement("h3");
    title.className = "card-title";
    title.textContent = resource.title;

    var meta = document.createElement("div");
    meta.className = "card-meta";
    var size = document.createElement("span");
    size.textContent = formatSize(resource.size);
    var date = document.createElement("span");
    date.textContent = formatDate(resource.lastUpdated);
    meta.append(size, date);

    var actions = document.createElement("div");
    actions.className = "card-actions";
    if (canPreview(resource)) {
      var preview = document.createElement("a");
      preview.className = "card-action";
      preview.href = resource.url;
      preview.target = "_blank";
      preview.rel = "noopener noreferrer";
      preview.textContent = "Preview ↗";
      preview.setAttribute("aria-label", "Preview " + resource.title + " in a new tab");
      actions.appendChild(preview);
    } else {
      var unavailable = document.createElement("span");
      unavailable.className = "card-action unavailable";
      unavailable.textContent = "No preview";
      unavailable.setAttribute("aria-label", "Preview unavailable for " + normalizedExtension(resource) + " files");
      actions.appendChild(unavailable);
    }
    var download = document.createElement("a");
    download.className = "card-action download";
    download.href = resource.url;
    download.download = "";
    download.textContent = "Download ↓";
    download.setAttribute("aria-label", "Download " + resource.title);
    actions.appendChild(download);
    article.append(top, title, meta, actions);
    return article;
  }

  function renderCategories() {
    categoryList.textContent = "";
    categories.forEach(function (slug) {
      var button = document.createElement("button");
      button.className = "category-chip";
      button.type = "button";
      button.dataset.category = slug;
      button.setAttribute("aria-pressed", selectedCategory === slug ? "true" : "false");
      var icon = document.createElement("span");
      icon.className = "chip-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = categoryIcons[slug];
      var label = document.createElement("span");
      label.textContent = categoryNames[slug];
      button.append(icon, label);
      button.addEventListener("click", function () {
        selectedCategory = selectedCategory === slug ? "" : slug;
        renderCategories();
        renderResources();
        document.getElementById("resources").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      categoryList.appendChild(button);
    });
  }

  function filteredResources() {
    var query = searchTerm.trim().toLocaleLowerCase();
    return resources.filter(function (resource) {
      var category = String(resource.category || "").toLocaleLowerCase();
      var title = String(resource.title || "").toLocaleLowerCase();
      var extension = normalizedExtension(resource);
      var searchMatches = !query || title.indexOf(query) !== -1 || category.indexOf(query) !== -1 ||
        humanizeCategory(resource.category).toLocaleLowerCase().indexOf(query) !== -1;
      return searchMatches && (!selectedCategory || resource.category === selectedCategory) &&
        (!selectedType || extension === selectedType);
    });
  }

  function renderResources() {
    var filtered = filteredResources();
    allGrid.textContent = "";
    filtered.forEach(function (resource) {
      allGrid.appendChild(createCard(resource));
    });
    count.textContent = String(filtered.length);
    countLabel.textContent = filtered.length === 1 ? "resource" : "resources";

    var active = [];
    if (selectedCategory) active.push(humanizeCategory(selectedCategory));
    if (selectedType) active.push(selectedType.toUpperCase());
    if (searchTerm.trim()) active.push('Search: "' + searchTerm.trim() + '"');
    activeFilter.textContent = active.join(" · ");

    var noMatches = filtered.length === 0;
    resourceEmpty.hidden = !noMatches;
    allGrid.hidden = noMatches;
    document.getElementById("empty-title").textContent = noMatches && selectedCategory ?
      "No " + humanizeCategory(selectedCategory) + " resources found" : "No resources found";
    document.getElementById("empty-copy").textContent = resources.length === 0 ?
      "Resources are being prepared. Please check back soon." : "Try adjusting your search or filters.";

    latestGrid.textContent = "";
    resources.slice(0, 6).forEach(function (resource) {
      latestGrid.appendChild(createCard(resource));
    });
    latestEmpty.hidden = resources.length > 0;
    latestGrid.hidden = resources.length === 0;
  }

  function populateTypeFilter() {
    var extensions = Array.from(new Set(resources.map(normalizedExtension).filter(Boolean))).sort();
    extensions.forEach(function (extension) {
      var option = document.createElement("option");
      option.value = extension;
      option.textContent = extension.toUpperCase();
      typeFilter.appendChild(option);
    });
  }

  function clearFilters() {
    selectedCategory = "";
    selectedType = "";
    searchTerm = "";
    searchInput.value = "";
    typeFilter.value = "";
    renderCategories();
    renderResources();
  }

  document.getElementById("search-form").addEventListener("submit", function (event) {
    event.preventDefault();
    searchTerm = searchInput.value;
    renderResources();
    document.getElementById("resources").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  searchInput.addEventListener("input", function () {
    searchTerm = searchInput.value;
    renderResources();
  });
  typeFilter.addEventListener("change", function () {
    selectedType = typeFilter.value;
    renderResources();
  });
  document.getElementById("clear-filters").addEventListener("click", clearFilters);
  document.getElementById("empty-clear").addEventListener("click", clearFilters);
  document.getElementById("clear-category").addEventListener("click", function () {
    selectedCategory = "";
    renderCategories();
    renderResources();
  });
  document.getElementById("current-year").textContent = String(new Date().getFullYear());

  renderCategories();
  fetch("resources.json")
    .then(function (response) {
      if (!response.ok) throw new Error("Unable to load the resource index.");
      return response.json();
    })
    .then(function (data) {
      if (!Array.isArray(data)) throw new Error("The resource index has an invalid format.");
      resources = data.filter(function (resource) {
        return resource && typeof resource.title === "string" &&
          typeof resource.category === "string" && isSafeResourceUrl(resource.url);
      }).sort(function (first, second) {
        return String(second.lastUpdated || "").localeCompare(String(first.lastUpdated || "")) ||
          first.title.localeCompare(second.title);
      });
      populateTypeFilter();
      renderResources();
    })
    .catch(function (error) {
      console.error("Tech with VMR resource library:", error);
      loadError.hidden = false;
      document.getElementById("resource-grid").hidden = true;
      document.getElementById("resource-empty").hidden = true;
      document.getElementById("latest-grid").hidden = true;
      document.getElementById("latest-empty").hidden = false;
      document.getElementById("latest-empty").textContent = "The resource library could not be loaded. Please refresh the page.";
    });
}());
