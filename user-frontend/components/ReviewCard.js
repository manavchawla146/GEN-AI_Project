// components/ReviewCard.js (light theme only)
const ReviewCard = {
  props: {
    review: { type: Object, required: true }
  },
  data() {
    return {
      expanded: false
    };
  },
  computed: {
    formattedDate() {
      const d = this.review && this.review.created_at;
      if (!d) return "";
      try {
        const dt = new Date(d);
        if (isNaN(dt.getTime())) return "";
        return dt.toLocaleDateString("en-IN", {
          year: "numeric",
          month: "short",
          day: "numeric"
        });
      } catch (e) {
        return "";
      }
    },
    initials() {
      const name = (this.review && (this.review.name || "")) || "";
      const parts = name.trim().split(/\s+/);
      if (parts.length === 0 || !parts[0]) return "A";
      if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
      return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
    },
    safeRating() {
      const r = parseInt(this.review && this.review.rating) || 0;
      return Math.max(0, Math.min(5, r));
    },
    starsText() {
      return `${this.safeRating} out of 5`;
    },
    previewText() {
      const text = (this.review && this.review.content) || "";
      if (this.expanded) return text;
      if (text.length <= 180) return text;
      return text.slice(0, 180).trim() + "...";
    }
  },
  methods: {
    toggleExpand() {
      this.expanded = !this.expanded;
    }
  },
  template: `
    <article class="bg-white rounded-2xl shadow-lg overflow-hidden transform hover:-translate-y-1 transition-all duration-200">
      <!-- header / avatar -->
      <div class="flex items-center gap-3 px-5 py-4 bg-gradient-to-r from-white to-gray-50">
        <div class="flex-shrink-0">
          <div class="w-12 h-12 rounded-full flex items-center justify-center text-white font-semibold text-lg"
               :class="{'bg-gray-400': !review.avatar, 'bg-gradient-to-br from-indigo-500 to-purple-500': review.avatar}">
            <!-- if you have avatar url use <img> else initials -->
            <template v-if="review.avatar">
              <img :src="review.avatar" alt="avatar" class="w-12 h-12 rounded-full object-cover" />
            </template>
            <template v-else>
              {{ initials }}
            </template>
          </div>
        </div>

        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between">
            <div>
              <h3 class="font-semibold text-gray-900 leading-tight text-sm md:text-base">
                {{ review.name || "Anonymous" }}
              </h3>
              <p v-if="formattedDate" class="text-xs text-gray-500 mt-0.5">
                {{ formattedDate }}
              </p>
            </div>

            <div class="flex items-center gap-2">
              <div class="flex items-center" :aria-label="starsText" role="img" title="Rating">
                <span v-for="n in 5" :key="n" class="text-yellow-400 text-sm md:text-base">
                  <span v-if="n <= safeRating">★</span><span v-else>☆</span>
                </span>
              </div>
              <span class="text-sm text-gray-600 hidden md:inline">
                {{ safeRating }}/5
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- body -->
      <div class="px-5 py-4">
        <p class="text-sm text-gray-700 leading-relaxed">
          {{ previewText }}
        </p>

        <div v-if="(review.content || '').length > 180" class="mt-3">
          <button
            @click="toggleExpand"
            class="text-indigo-600 text-sm font-medium hover:underline focus:outline-none"
            :aria-expanded="expanded"
          >
            {{ expanded ? "Show less" : "Read more" }}
          </button>
        </div>
      </div>
    </article>
  `
};

