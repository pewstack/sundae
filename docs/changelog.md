---
outline: false
---

# Changelog

Release notes are pulled from [GitHub releases](https://github.com/pewstack/sundae/releases) when the docs are built.

<script setup>
import { data as releases } from './.vitepress/loaders/Releases.data'

const formatDate = (date) => date && new Date(date).toISOString().slice(0, 10)
</script>

<p v-if="releases.length === 0">No releases yet.</p>

<section v-for="release in releases" :key="release.tag">
  <h2 :id="release.tag"><a :href="release.url">{{ release.name }}</a></h2>
  <p v-if="release.date"><time :datetime="release.date">{{ formatDate(release.date) }}</time></p>
  <div class="vp-doc" v-html="release.html" />
</section>
